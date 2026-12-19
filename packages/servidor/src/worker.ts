import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import { registrarRecebimentos } from "./eventos/consumidor";
import { ErroPublicacao, type PublicadorEventos } from "./eventos/publicador";
import { criarRouter } from "./rotas";

export { HashSenha } from "./hash-senha";

const criarPublicadorFila = (
  fila: WorkerEnv["FILA_EVENTOS"],
): PublicadorEventos => ({
  publicarTopico: (tipo, eventos) =>
    Effect.tryPromise({
      try: () => fila.sendBatch(eventos.map((evento) => ({ body: evento }))),
      catch: (causa) =>
        new ErroPublicacao({
          tipo,
          causa: new Error("Falha ao publicar evento na fila", {
            cause: causa,
          }),
        }),
    }),
});

const consumirLote = (
  mensagens: ReadonlyArray<{ readonly body: unknown }>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const banco = yield* criarServicoBanco(
      env.CONEXAO_BANCO.connectionString,
      criarPublicadorFila(env.FILA_EVENTOS),
    );
    yield* registrarRecebimentos(
      mensagens.map((mensagem) => mensagem.body),
      consumirEventoPrivacidade,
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
