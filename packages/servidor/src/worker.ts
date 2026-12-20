import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { criarOperacoesIdentidade } from "../modulos/identidade/auth";
import { criarBordaIdentidade } from "../modulos/identidade/rotas";
import { Effect, Redacted } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { coordenadorQrDaSessao } from "../modulos/eventos-ao-vivo/qr-sala";
import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import { registrarRecebimentos } from "./eventos/consumidor";
import { criarPublicadorFila } from "./eventos/fila";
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
          : Effect.void,
    ).pipe(Effect.provideService(ServicoBanco, banco));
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
      async (contexto, recurso, permitido) => {
        if (permitido) return;
        await Effect.runPromise(
          Effect.scoped(
            Effect.gen(function* () {
              const banco = yield* criarBancoWorker(env);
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
            Effect.flatMap(criarBancoWorker(env), (banco) =>
              operacao.pipe(Effect.provideService(ServicoBanco, banco)),
            ),
          ),
        ),
      env.PRAZOS_TITULAR,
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
    ),
  );
  const { matched, response } = await rpcHandler.handle(request, {
    prefix: "/rpc",
  });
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
    batch: MessageBatch<EventoDominio>,
    env: WorkerEnv,
  ): Promise<void> {
    await Effect.runPromise(Effect.scoped(consumirLote(batch.messages, env)));
  },
};
