import type { EventoDominio } from "@mind/contrato";
import { Effect, Redacted } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import {
  acordarNotificacoes,
  criarFluxoNotificacoes,
} from "../modulos/notificacoes/tempo-real";
import { coordenadorQrDaSessao } from "../modulos/eventos-ao-vivo/qr-sala";
import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import { registrarRecebimentos } from "./eventos/consumidor";
import { criarPublicadorFila } from "./eventos/fila";
import { criarRouter } from "./rotas";
import type { ResolvedorContextos } from "./rotas/contexto";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import type { AutorizarCatalogo } from "../modulos/midia/servico";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";

export { HashSenha } from "./hash-senha";
export { NotificacoesDaEmpresa } from "../modulos/notificacoes/tempo-real";
export { AgendaMind } from "./agendamentos/composicao";

export { QrSessao } from "../modulos/eventos-ao-vivo/qr-sala";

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

const consumirLote = (
  mensagens: ReadonlyArray<{ readonly body: unknown }>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const banco = yield* criarBancoWorker(env);
    yield* registrarRecebimentos(
      mensagens.map((mensagem) => mensagem.body),
      (transacao, evento) =>
        Effect.gen(function* () {
          yield* consumirEventoPrivacidade(transacao, evento);
          yield* projetarEvento(transacao.consultas, evento);
        }),
      (evento) =>
        evento.tipo === "privacidade.marcador_expurgo_agendado"
          ? agendarExpurgoPrivacidade(env, evento)
          : evento.tipo === "notificacao.enviada"
            ? acordarNotificacoes(
                env.NOTIFICACOES_TEMPO_REAL,
                evento.empresa,
                evento.payload.usuarioId,
              )
            : Effect.void,
    ).pipe(Effect.provideService(ServicoBanco, banco));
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
      criarFluxoNotificacoes(
        env.NOTIFICACOES_TEMPO_REAL,
        criarBancoWorker(env),
      ),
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
    batch: MessageBatch<EventoDominio>,
    env: WorkerEnv,
  ): Promise<void> {
    await Effect.runPromise(Effect.scoped(consumirLote(batch.messages, env)));
  },
};
