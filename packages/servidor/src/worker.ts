import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import { registrarRecebimentos } from "./eventos/consumidor";
import { criarPublicadorFila } from "./eventos/fila";
import { criarRouter } from "./rotas";

export { HashSenha } from "./hash-senha";
export { AgendaMind } from "./agendamentos/composicao";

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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const rpcHandler = new RPCHandler(
      criarRouter(
        {
          autenticado: () => null,
          chaveApi: () => null,
        },
        (operacao) =>
          Effect.runPromise(
            Effect.scoped(
              Effect.gen(function* () {
                const banco = yield* criarServicoBanco(
                  env.CONEXAO_BANCO.connectionString,
                  criarPublicadorFila(env.FILA_EVENTOS),
                );
                return yield* operacao.pipe(
                  Effect.provideService(ServicoBanco, banco),
                );
              }),
            ),
          ),
        env.PRAZOS_TITULAR,
        () =>
          Promise.reject(
            new Error(
              "O contrato de remoção de Identidade ainda não está integrado neste Worker",
            ),
          ),
        criarServicoBanco(
          env.CONEXAO_BANCO.connectionString,
          criarPublicadorFila(env.FILA_EVENTOS),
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
  },

  async queue(
    batch: MessageBatch<EventoDominio>,
    env: WorkerEnv,
  ): Promise<void> {
    await Effect.runPromise(Effect.scoped(consumirLote(batch.messages, env)));
  },
};
