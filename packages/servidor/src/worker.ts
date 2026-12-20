import type { EventoDominio } from "@mind/contrato";
import { Effect, Redacted } from "effect";
import { RPCHandler } from "@orpc/server/fetch";

import type { WorkerEnv } from "../../../alchemy.run.ts";
import { projetarEvento } from "../modulos/metricas/projecoes";
import { criarServicoBanco, ServicoBanco } from "./banco/servico";
import { registrarRecebimentos } from "./eventos/consumidor";
import { ErroPublicacao, type PublicadorEventos } from "./eventos/publicador";
import { criarRouter } from "./rotas";
import type { ResolvedorContextos } from "./rotas/contexto";
import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import type { AutorizarCatalogo } from "../modulos/midia/servico";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";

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
      ({ consultas }, evento) => projetarEvento(consultas, evento),
    ).pipe(Effect.provideService(ServicoBanco, banco));
  });

export const atenderWorker = async (
  request: Request,
  env: WorkerEnv,
  resolver: ResolvedorContextos,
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
  const rpcHandler = new RPCHandler(
    criarRouter(resolver, {
      abrirBanco: criarBancoWorker(env),
      autorizarCatalogo,
      armazenamento: criarArmazenamentoR2(
        env.MIDIA,
        env.MIDIA_UPLOAD,
        env.MIDIA_ORIGEM,
        segredo,
      ),
    }),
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
    );
  },

  async queue(
    batch: MessageBatch<EventoDominio>,
    env: WorkerEnv,
  ): Promise<void> {
    await Effect.runPromise(Effect.scoped(consumirLote(batch.messages, env)));
  },
};
