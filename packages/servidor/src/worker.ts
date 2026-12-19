import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import type { WorkerEnv } from "../../../alchemy.run.ts";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import { registrarRecebimentos } from "./eventos/consumidor";
import { criarPublicadorFila } from "./eventos/fila";
import { criarRouter } from "./rotas";

export { HashSenha } from "./hash-senha";
export { AgendaMind } from "./agendamentos/composicao";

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
    ).pipe(Effect.provideService(ServicoBanco, banco));
  });

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const rpcHandler = new RPCHandler(
      criarRouter(
        { autenticado: () => null, chaveApi: () => null },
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
