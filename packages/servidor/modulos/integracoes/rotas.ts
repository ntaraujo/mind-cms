import {
  eventoDominioIdSchema,
  errosSegredoWebhook,
  integracoesContrato,
  integracoesEscoposApi,
  type CredencialGestao,
  type EventoDaEmpresa,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Clock, Effect } from "effect";
import {
  type BancoComContexto,
  type criarServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { sinaisIntegracao } from "./schema";
import { type criarDefinidores } from "../../src/rotas/contexto";
import {
  alterarEventosDestino,
  cadastrarDestino,
  historicoDestino,
  listarDestinos,
  removerDestino,
  rotacionarSegredoDestino,
} from "./destinos";
import type { ProtecaoWebhook } from "./segredo";

const contextoDaCredencial = (credencial: CredencialGestao) => ({
  empresaId: credencial.contexto.empresaId,
  usuarioId:
    credencial.tipo === "sessao" ? credencial.contexto.usuarioId : null,
});

const permitida = (
  credencial: CredencialGestao,
  escopo: "ler" | "gerenciar",
) =>
  credencial.tipo === "sessao"
    ? credencial.contexto.papeis.includes("admin")
    : credencial.contexto.escopos.includes(integracoesEscoposApi[escopo]);

export const criarRotasIntegracoes = (
  {
    autenticada,
    comChaveApi,
    comSessaoOuChaveApi,
  }: ReturnType<typeof criarDefinidores>,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  protecao: ProtecaoWebhook,
) => {
  const executar: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      Effect.flatMap(abrirBanco, (banco) => banco.executar(contexto, corpo)),
    );

  const auditar = (credencial: CredencialGestao, recurso: string) => {
    const { empresaId, usuarioId } = contextoDaCredencial(credencial);
    return Effect.runPromise(
      executar({ empresaId, usuarioId }, (transacao) =>
        Effect.gen(function* () {
          const agora = yield* Clock.currentTimeMillis;
          yield* transacao.registrarEvento({
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "auditoria.registro_solicitado",
            empresa: empresaId,
            versao: 1,
            ocorridoEm: new Date(agora).toISOString(),
            payload: { usuarioId, acao: "acesso_negado", recurso },
          });
        }),
      ),
    );
  };

  const operar = <A, E>(
    credencial: CredencialGestao,
    corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) => Effect.runPromise(executar(contextoDaCredencial(credencial), corpo));

  const r = integracoesContrato;
  return {
    receberSinal: comChaveApi(r.receberSinal).handler(
      async ({ context, input, errors }) => {
        const credencial: CredencialGestao = {
          tipo: "chave-api",
          contexto: context,
        };
        if (!context.escopos.includes(integracoesEscoposApi.sinais)) {
          await auditar(credencial, "integracoes.receberSinal");
          throw errors.SEM_PERMISSAO();
        }
        return operar(credencial, (tx) =>
          Effect.gen(function* () {
            const id = eventoDominioIdSchema.parse(crypto.randomUUID());
            const recebidoEm = new Date(
              yield* Clock.currentTimeMillis,
            ).toISOString();
            const payload = {
              ...input,
              origem: { tipo: "integracao", chaveApiId: context.chaveApiId },
            } satisfies Extract<
              Extract<EventoDaEmpresa, { tipo: "sinal.recebido" }>["payload"],
              { origem: { tipo: "integracao" } }
            >;
            yield* tx.consultas.insert(sinaisIntegracao).values({
              empresaId: context.empresaId,
              eventoId: id,
              recebidoEm,
              validadeAte: input.validoAte,
              payload,
            });
            yield* tx.registrarEvento({
              id,
              tipo: "sinal.recebido",
              versao: 1,
              empresa: context.empresaId,
              ocorridoEm: recebidoEm,
              payload,
            });
            return { eventoId: id };
          }),
        );
      },
    ),

    destinos: {
      listar: comSessaoOuChaveApi(r.destinos.listar).handler(
        async ({ context: { credencial }, errors }) => {
          if (!permitida(credencial, "ler")) {
            await auditar(credencial, "integracoes.destinos.listar");
            throw errors.SEM_PERMISSAO();
          }
          return operar(credencial, listarDestinos);
        },
      ),
      cadastrar: autenticada(r.destinos.cadastrar).handler(
        async ({ context, input, errors }) => {
          const credencial: CredencialGestao = {
            tipo: "sessao",
            contexto: context,
          };
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, "integracoes.destinos.cadastrar");
            throw errors.SEM_PERMISSAO();
          }
          return operar(credencial, (tx) =>
            cadastrarDestino(tx, context.empresaId, input, protecao).pipe(
              Effect.catchTag("ProtecaoWebhookIndisponivel", () =>
                Effect.fail(
                  new ORPCError("PROTECAO_WEBHOOK_INDISPONIVEL", {
                    ...errosSegredoWebhook.PROTECAO_WEBHOOK_INDISPONIVEL,
                    defined: true,
                  }),
                ),
              ),
            ),
          );
        },
      ),
      rotacionarSegredo: autenticada(r.destinos.rotacionarSegredo).handler(
        async ({ context, input, errors }) => {
          const credencial: CredencialGestao = {
            tipo: "sessao",
            contexto: context,
          };
          const recurso = "integracoes.destinos.rotacionarSegredo";
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, recurso);
            throw errors.SEM_PERMISSAO();
          }
          const [destino] = await operar(credencial, (tx) =>
            rotacionarSegredoDestino(
              tx,
              context.empresaId,
              input.destinoId,
              input.segredo,
              protecao,
            ).pipe(
              Effect.catchTag("ProtecaoWebhookIndisponivel", () =>
                Effect.fail(
                  new ORPCError("PROTECAO_WEBHOOK_INDISPONIVEL", {
                    ...errosSegredoWebhook.PROTECAO_WEBHOOK_INDISPONIVEL,
                    defined: true,
                  }),
                ),
              ),
            ),
          );
          if (destino === undefined) {
            await auditar(credencial, recurso);
            throw errors.NAO_ENCONTRADO();
          }
          return destino;
        },
      ),
      alterarEventos: comSessaoOuChaveApi(r.destinos.alterarEventos).handler(
        async ({ context: { credencial }, input, errors }) => {
          const recurso = "integracoes.destinos.alterarEventos";
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, recurso);
            throw errors.SEM_PERMISSAO();
          }
          const [destino] = await operar(credencial, (tx) =>
            alterarEventosDestino(tx, input.destinoId, input.eventos),
          );
          if (destino === undefined) {
            await auditar(credencial, recurso);
            throw errors.NAO_ENCONTRADO();
          }
          return destino;
        },
      ),
      remover: comSessaoOuChaveApi(r.destinos.remover).handler(
        async ({ context: { credencial }, input, errors }) => {
          const recurso = "integracoes.destinos.remover";
          if (!permitida(credencial, "gerenciar")) {
            await auditar(credencial, recurso);
            throw errors.SEM_PERMISSAO();
          }
          const [destino] = await operar(credencial, (tx) =>
            removerDestino(tx, input.destinoId),
          );
          if (destino === undefined) {
            await auditar(credencial, recurso);
            throw errors.NAO_ENCONTRADO();
          }
          return destino;
        },
      ),
    },
    entregas: comSessaoOuChaveApi(r.entregas).handler(
      async ({ context: { credencial }, input, errors }) => {
        const recurso = "integracoes.entregas";
        if (!permitida(credencial, "ler")) {
          await auditar(credencial, recurso);
          throw errors.SEM_PERMISSAO();
        }
        const entregas = await operar(credencial, (tx) =>
          historicoDestino(tx, input.destinoId),
        );
        if (entregas === null) {
          await auditar(credencial, recurso);
          throw errors.NAO_ENCONTRADO();
        }
        return entregas;
      },
    ),
  };
};
