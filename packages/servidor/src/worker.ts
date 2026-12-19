import { caminhoLeituraMidia, entregarMidia } from "../modulos/midia/leitura";
import { criarArmazenamentoR2 } from "../modulos/midia/r2";
import {
  errosBase,
  eventoDominioIdSchema,
  type EventoDominio,
} from "@mind/contrato";
import { Effect, Redacted } from "effect";
import { ORPCError } from "@orpc/server";
import { criarOperacoesIdentidade } from "../modulos/identidade/auth";
import { criarBordaIdentidade } from "../modulos/identidade/rotas";
import { RPCHandler } from "@orpc/server/fetch";

import { consumirEventoPrivacidade } from "../modulos/privacidade/consumidor";
import type { WorkerEnv } from "../../../alchemy.run.ts";
import {
  PacoteConteudoIndisponivel,
  type ResolverPacoteConteudo,
} from "../modulos/conteudo/leitura";
import { obterPacoteContratado } from "../modulos/empresas/operacoes";
import { projetarEvento } from "../modulos/metricas/projecoes";
import {
  criarServicoBanco,
  ServicoBanco,
  type BancoComContexto,
} from "./banco/servico";
import { consumirEventos, registrarRecebimento } from "./eventos/consumidor";
import { comporTutor } from "./composicao-tutor";
import { criarPublicadorFila } from "./eventos/fila";
import { criarRouterComTutor } from "./rotas";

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

const resolverPacote: ResolverPacoteConteudo = (tx) =>
  obterPacoteContratado(tx).pipe(
    Effect.catchTag("EmpresaNaoEncontrada", (cause) =>
      Effect.fail(new PacoteConteudoIndisponivel({ cause })),
    ),
  );

const consumirLote = (
  mensagens: ReadonlyArray<{ readonly body: unknown }>,
  env: WorkerEnv,
) =>
  Effect.gen(function* () {
    const banco = yield* criarBancoWorker(env);
    const { consumirPublicacao } = comporTutor(
      env,
      criarBancoWorker(env),
      resolverPacote,
    );
    yield* consumirEventos(
      mensagens.map((mensagem) => mensagem.body),
      (evento) =>
        Effect.gen(function* () {
          if (
            evento.tipo === "aula.publicada" ||
            evento.tipo === "documento_apoio.publicado"
          ) {
            yield* consumirPublicacao(evento);
            return;
          }
          yield* registrarRecebimento(evento, (transacao, eventoRecebido) =>
            eventoRecebido.tipo === "privacidade.marcador_expurgo_agendado"
              ? agendarExpurgoPrivacidade(env, eventoRecebido)
              : Effect.gen(function* () {
                  yield* consumirEventoPrivacidade(transacao, eventoRecebido);
                  yield* projetarEvento(transacao.consultas, eventoRecebido);
                }),
          );
        }),
    ).pipe(Effect.provideService(ServicoBanco, banco));
  });

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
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
    const executar: BancoComContexto["executar"] = (contexto, corpo) =>
      Effect.scoped(
        criarBancoWorker(env).pipe(
          Effect.flatMap((banco) => banco.executar(contexto, corpo)),
        ),
      );
    const rpcHandler = new RPCHandler(
      criarRouterComTutor(
        [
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
            resolverPacote,
          },
          executar,
          (operacao) =>
            Effect.runPromise(
              Effect.scoped(
                criarBancoWorker(env).pipe(
                  Effect.flatMap((banco) =>
                    operacao.pipe(Effect.provideService(ServicoBanco, banco)),
                  ),
                ),
              ),
            ),
          env.PRAZOS_TITULAR,
          {
            abrirBanco: criarBancoWorker(env),
            armazenamento: criarArmazenamentoR2(
              env.MIDIA,
              env.MIDIA_UPLOAD,
              env.MIDIA_ORIGEM,
              segredo,
            ),
          },
        ],
        env,
        comporTutor(env, criarBancoWorker(env), resolverPacote).fronteiras,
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
