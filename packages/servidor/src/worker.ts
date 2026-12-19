import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
} from "@mind/contrato";
import { Effect } from "effect";
import { ORPCError } from "@orpc/server";
import { criarOperacoesIdentidade } from "../modulos/identidade/auth";
import { criarBordaIdentidade } from "../modulos/identidade/rotas";
import { RPCHandler } from "@orpc/server/fetch";

import type { WorkerEnv } from "../../../alchemy.run.ts";
import { PacoteConteudoIndisponivel } from "../modulos/conteudo/leitura";
import { projetarEvento } from "../modulos/metricas/projecoes";
import {
  criarServicoBanco,
  ServicoBanco,
  type BancoComContexto,
} from "./banco/servico";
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const { origin } = new URL(request.url);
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
    const executar: BancoComContexto["executar"] = (contexto, corpo) =>
      Effect.scoped(
        criarBancoWorker(env).pipe(
          Effect.flatMap((banco) => banco.executar(contexto, corpo)),
        ),
      );
    const rpcHandler = new RPCHandler(
      criarRouter(
        borda,
        publicador,
        async (contexto, recurso, permitido) => {
          if (permitido) return;
          await Effect.runPromise(
            Effect.scoped(
              Effect.gen(function* () {
                const banco = yield* criarServicoBanco(
                  env.CONEXAO_BANCO.connectionString,
                  publicador,
                );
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
        {
          abrirBanco: criarServicoBanco(
            env.CONEXAO_BANCO.connectionString,
            publicador,
          ),
          // Sem Empresas nesta onda, nenhuma sessão recebe pacote de conteúdo.
          resolverPacote: () => Effect.fail(new PacoteConteudoIndisponivel()),
        },
        executar,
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
  },

  async queue(
    batch: MessageBatch<EventoDominio>,
    env: WorkerEnv,
  ): Promise<void> {
    await Effect.runPromise(Effect.scoped(consumirLote(batch.messages, env)));
  },
};
