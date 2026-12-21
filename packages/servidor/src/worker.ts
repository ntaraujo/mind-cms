import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { criarOperacoesIdentidade } from "../modulos/identidade/auth";
import { criarBordaIdentidade } from "../modulos/identidade/rotas";
import { Cause, Effect, Redacted, Result } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { coordenadorQrDaSessao } from "../modulos/eventos-ao-vivo/qr-sala";
import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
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
import type { DesfechoEvento, ReceptorDesfecho } from "./eventos/publicador";
import { criarRouter } from "./rotas";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import type { AutorizarCatalogo } from "../modulos/midia/servico";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";

export { HashSenha } from "./hash-senha";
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

const criarReceptorWorker = () => {
  const desfechos: DesfechoEvento[] = [];
  const receber: ReceptorDesfecho = (desfecho) => {
    desfechos.push(desfecho);
  };
  const houveFalha = () =>
    desfechos.some(
      (desfecho) =>
        desfecho.estado !== "ja_aceita" &&
        (desfecho.estado === "preparacao_falhou" ||
          desfecho.estado === "prazo_topico" ||
          Result.isFailure(desfecho.publicacao) ||
          Result.isFailure(desfecho.registro)),
    );
  const decidir = () => {
    for (const desfecho of desfechos) {
      if (desfecho.estado === "ja_aceita") continue;
      if (desfecho.estado === "preparacao_falhou") {
        console.error("FalhaPreparacaoPublicacao", {
          eventoId: desfecho.eventoId,
        });
        continue;
      }
      if (desfecho.estado === "prazo_topico") {
        console.error("PrazoPublicacao", { eventoId: desfecho.eventoId });
      }
      if (
        desfecho.estado === "publicado" &&
        Result.isFailure(desfecho.publicacao)
      ) {
        const categoria = Cause.isTimeoutError(
          desfecho.publicacao.failure.causa.causa,
        )
          ? "PrazoPublicacao"
          : "FalhaPublicacao";
        console.error(categoria, { eventoId: desfecho.eventoId });
      }
      if (Result.isFailure(desfecho.registro)) {
        const categoria = Cause.isTimeoutError(desfecho.registro.failure.causa)
          ? "PrazoRegistroDesfecho"
          : "FalhaRegistroDesfecho";
        console.error(categoria, { eventoId: desfecho.eventoId });
      }
    }
  };
  return { receber, houveFalha, decidir };
};

const criarBancoWorker = (env: WorkerEnv, receber: ReceptorDesfecho) =>
  criarServicoBanco(
    env.CONEXAO_BANCO.connectionString,
    criarPublicadorFila(env.FILA_EVENTOS),
    receber,
  );

const protecaoWebhookWorker = (env: WorkerEnv) =>
  criarProtecaoWebhook(Redacted.make(env.INTEGRACOES_CHAVE_PROTECAO));

const consumirMensagem = (
  mensagem: Message<CorpoFilaCompartilhada>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const receptor = criarReceptorWorker();
    const banco = yield* criarBancoWorker(env, receptor.receber);
    const protecao = protecaoWebhookWorker(env);
    const consumir = criarConsumidorFilaCompartilhada({
      banco,
      houveFalhaPublicacao: receptor.houveFalha,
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
    });
    const resultado = yield* consumir(mensagem).pipe(
      Effect.ensuring(Effect.sync(receptor.decidir)),
    );
    if (resultado.estado === "nova_tentativa") {
      // O estado da tentativa e a DLQ são a fonte do diagnóstico. Não logue causa,
      // payload, headers nem dados do destino aqui: podem conter dados privados.
      console.warn("Nova tentativa de mensagem da fila", {
        id: mensagem.id,
        numero: mensagem.attempts,
      });
    }
  });

export const atenderWorker = async (
  request: Request,
  env: WorkerEnv,
  autorizarCatalogo: AutorizarCatalogo,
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
  const { origin } = url;
  if (
    request.headers.has("origin") &&
    request.headers.get("origin") !== origin
  ) {
    return new Response(null, { status: 403 });
  }
  const cookies: string[] = [];
  const receptor = criarReceptorWorker();
  const operacoes = criarOperacoesIdentidade(
    env.CONEXAO_BANCO.connectionString,
    origin,
    env.SEGREDO_IDENTIDADE,
    env.HASH_SENHA.getByName(crypto.randomUUID()),
    request.headers,
  );
  const borda = criarBordaIdentidade(operacoes, request.headers, cookies);
  const publicador = criarPublicadorFila(env.FILA_EVENTOS);
  const rpcHandler = new RPCHandler(
    criarRouter(
      borda,
      publicador,
      receptor.receber,
      async (contexto, recurso, permitido) => {
        if (permitido) return;
        await Effect.runPromise(
          Effect.scoped(
            Effect.gen(function* () {
              const banco = yield* criarBancoWorker(env, receptor.receber);
              yield* banco.executar(contexto, (tx) =>
                tx.registrarEvento({
                  id: eventoDominioIdSchema.parse(crypto.randomUUID()),
                  tipo: "auditoria.registro_solicitado",
                  versao: 1,
                  empresa: contexto.empresaId,
                  ocorridoEm: new Date().toISOString(),
                  payload: {
                    usuarioId: contexto.usuarioId,
                    acao: "acesso_negado",
                    recurso,
                  },
                }),
              );
            }),
          ),
        );
        throw new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO);
      },
      (operacao) =>
        Effect.runPromise(
          Effect.scoped(
            Effect.flatMap(criarBancoWorker(env, receptor.receber), (banco) =>
              operacao.pipe(Effect.provideService(ServicoBanco, banco)),
            ),
          ),
        ),
      env.PRAZOS_TITULAR,
      {
        abrirBanco: criarBancoWorker(env, receptor.receber),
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
  let resultado;
  try {
    resultado = await rpcHandler.handle(request, {
      prefix: "/rpc",
    });
  } finally {
    receptor.decidir();
  }
  const { matched, response } = resultado;
  if (matched) {
    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store");
    for (const cookie of cookies) headers.append("set-cookie", cookie);
    return new Response(response.body, { status: response.status, headers });
  }
  return new Response("Not Found", { status: 404 });
};

// Conteúdo ainda não fornece a decisão da aula/pacote nesta composição.
const autorizarCatalogoSemConsumidor: AutorizarCatalogo = () =>
  Effect.succeed("indisponivel");

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return atenderWorker(request, env, autorizarCatalogoSemConsumidor);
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
