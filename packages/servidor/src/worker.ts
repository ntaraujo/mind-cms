import {
  tipoTarefaIndexacaoTutor,
  type EventoDominio,
  type EventoDominioId,
} from "@mind/contrato";
import { Cause, Data, Effect, Redacted } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { criarLeitorConteudoPublicado } from "../modulos/conteudo/indice";
import { coordenadorQrDaSessao } from "../modulos/eventos-ao-vivo/qr-sala";
import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import {
  consumirPublicacaoTutor,
  FalhaCargaTutor,
} from "../modulos/tutor/indexador";
import { camadaWorkersAI, FalhaModeloTutor } from "../modulos/tutor/modelos";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import {
  criarConsumidorFilaCompartilhada,
  type CorpoFilaCompartilhada,
} from "./eventos/fila-compartilhada";
import { criarProtecaoWebhook } from "../modulos/integracoes/segredo";
import { criarEnvioWebhook } from "../modulos/integracoes/transporte";
import { criarPublicadorFila } from "./eventos/fila";
import { criarResolvedorPacote, criarRouter } from "./rotas";
import type { ResolvedorContextos } from "./rotas/contexto";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import type { AutorizarCatalogo } from "../modulos/midia/servico";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";

export { HashSenha } from "./hash-senha";
export { AgendaMind } from "./agendamentos/composicao";

export { QrSessao } from "../modulos/eventos-ao-vivo/qr-sala";

class FalhaTarefaIndexacaoTutor extends Data.TaggedError(
  "FalhaTarefaIndexacaoTutor",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Error;
}> {
  get etapa() {
    if (this.causa instanceof FalhaCargaTutor) return "fonte";
    if (this.causa instanceof FalhaModeloTutor) return "embedding";
    if (Cause.isTimeoutError(this.causa)) return "prazo";
    return "persistencia";
  }
}

const agendarExpurgoPrivacidade = (
  env: WorkerEnv,
  evento: Extract<
    EventoDominio,
    { tipo: "privacidade.marcador_expurgo_agendado" }
  >,
) =>
  Effect.tryPromise({
    try: () => {
      const { usuarioId, removidoEm, expurgarEm } = evento.payload;
      const tarefa = env.AGENDA.getByName(evento.id);
      return tarefa.agendar({
        executarEm: expurgarEm,
        acao: {
          tipo: "privacidade.expurgar_marcador",
          empresaId: evento.empresa,
          usuarioId,
          removidoEm,
        },
      });
    },
    catch: (cause) =>
      new Error("Falha ao agendar expurgo do marcador", { cause }),
  }).pipe(Effect.timeout("30 seconds"));

const criarBancoWorker = (env: WorkerEnv) =>
  criarServicoBanco(
    env.CONEXAO_BANCO.connectionString,
    criarPublicadorFila(env.FILA_EVENTOS),
  );

const protecaoWebhookWorker = (env: WorkerEnv) =>
  criarProtecaoWebhook(Redacted.make(env.INTEGRACOES_CHAVE_PROTECAO));

const consumirMensagem = (
  mensagem: Message<CorpoFilaCompartilhada>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const banco = yield* criarBancoWorker(env);
    const protecao = protecaoWebhookWorker(env);
    const consumir = criarConsumidorFilaCompartilhada({
      banco,
      fila: env.FILA_EVENTOS,
      processarEvento: (transacao, evento) =>
        Effect.gen(function* () {
          yield* consumirEventoPrivacidade(transacao, evento);
          yield* projetarEvento(transacao.consultas, evento);
        }),
      aposCommit: (evento) =>
        evento.tipo === "privacidade.marcador_expurgo_agendado"
          ? agendarExpurgoPrivacidade(env, evento)
          : Effect.void,
      enviarWebhook: criarEnvioWebhook(protecao.abrir, (pedido) =>
        fetch(pedido),
      ),
      indexarTutor: (evento) => {
        const abrirBanco = criarBancoWorker(env);
        const leitorTutor = criarLeitorConteudoPublicado(
          abrirBanco,
          criarResolvedorPacote(abrirBanco),
        );
        return consumirPublicacaoTutor(leitorTutor, evento).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.provide(camadaWorkersAI(env.IA_TUTOR)),
          Effect.mapError(
            (causa) =>
              new FalhaTarefaIndexacaoTutor({ eventoId: evento.id, causa }),
          ),
          Effect.asVoid,
        );
      },
    });
    const resultado = yield* consumir(mensagem);
    if (resultado.estado === "nova_tentativa") {
      // O estado da tentativa e a DLQ são a fonte do diagnóstico. Não logue causa,
      // payload, headers nem dados do destino aqui: podem conter dados privados.
      const falhaTutor =
        resultado.causa instanceof FalhaTarefaIndexacaoTutor
          ? {
              tarefa: tipoTarefaIndexacaoTutor,
              eventoId: resultado.causa.eventoId,
              etapa: resultado.causa.etapa,
            }
          : {};
      console.warn("Nova tentativa de mensagem da fila", {
        id: mensagem.id,
        numero: mensagem.attempts,
        ...falhaTutor,
      });
    }
  });

export const atenderWorker = async (
  request: Request,
  env: WorkerEnv,
  resolver: ResolvedorContextos,
  autorizarCatalogo: AutorizarCatalogo,
  removerTitular: Parameters<typeof criarRouter>[3],
): Promise<Response> => {
  const url = new URL(request.url);
  const segredo = Redacted.make(env.MIDIA_CHAVE_LEITURA);
  if (url.pathname === caminhoLeituraMidia) {
    if (url.origin !== new URL(env.MIDIA_ORIGEM).origin) {
      return new Response(null, { status: 404 });
    }
    return Effect.runPromise(
      entregarMidia(request, url, env.MIDIA, env.MIDIA_IMAGENS, segredo),
    );
  }
  const rpcHandler = new RPCHandler(
    criarRouter(
      resolver,
      (operacao) =>
        Effect.runPromise(
          Effect.scoped(
            Effect.flatMap(criarBancoWorker(env), (banco) =>
              operacao.pipe(Effect.provideService(ServicoBanco, banco)),
            ),
          ),
        ),
      env.PRAZOS_TITULAR,
      removerTitular,
      {
        abrirBanco: criarBancoWorker(env),
        autorizarCatalogo,
        armazenamento: criarArmazenamentoR2(
          env.MIDIA,
          env.MIDIA_UPLOAD,
          env.MIDIA_ORIGEM,
          segredo,
        ),
      },
      coordenadorQrDaSessao(env.QR_SESSAO),
      protecaoWebhookWorker(env),
    ),
  );
  const { matched, response } = await rpcHandler.handle(request, {
    prefix: "/rpc",
  });
  if (matched) {
    return response;
  }
  return new Response("Not Found", { status: 404 });
};

// Conteúdo ainda não fornece a decisão da aula/pacote nesta composição.
const autorizarCatalogoSemConsumidor: AutorizarCatalogo = () =>
  Effect.succeed("indisponivel");

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return atenderWorker(
      request,
      env,
      {
        autenticado: () => null,
        chaveApi: () => null,
      },
      autorizarCatalogoSemConsumidor,
      () =>
        Promise.reject(
          new Error(
            "O contrato de remoção de Identidade ainda não está integrado neste Worker",
          ),
        ),
    );
  },

  async queue(
    batch: MessageBatch<CorpoFilaCompartilhada>,
    env: WorkerEnv,
  ): Promise<void> {
    const [mensagem] = batch.messages;
    if (mensagem === undefined) return;
    if (batch.messages.length !== 1) {
      throw new Error(
        "A fila compartilhada exige exatamente uma mensagem por lote",
      );
    }
    await Effect.runPromise(Effect.scoped(consumirMensagem(mensagem, env)));
  },
};
