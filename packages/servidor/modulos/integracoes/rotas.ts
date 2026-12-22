import {
  eventoDominioIdSchema,
  errosSegredoWebhook,
  integracoesContrato,
  marcaAuditoria,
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
import {
  recusarComAuditoria,
  type criarDefinidores,
} from "../../src/rotas/contexto";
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
    return executar({ empresaId, usuarioId }, (transacao) =>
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
    );
  };

  /** Registra a negação na auditoria e falha com o erro dado. */
  const negar = <F extends Error>(
    credencial: CredencialGestao,
    recurso: string,
    falha: () => F,
  ) => {
    return recusarComAuditoria(falha(), auditar(credencial, recurso));
  };

  const exigirPermissao = <F extends Error>(
    credencial: CredencialGestao,
    escopo: "ler" | "gerenciar",
    recurso: string,
    semPermissao: () => F,
  ) =>
    permitida(credencial, escopo)
      ? Effect.void
      : negar(credencial, recurso, semPermissao);

  /** O destino encontrado, ou a negação auditada com `NAO_ENCONTRADO`. */
  const encontrado = <A, F extends Error>(
    credencial: CredencialGestao,
    recurso: string,
    valor: A | null | undefined,
    naoEncontrado: () => F,
  ) =>
    valor === null || valor === undefined
      ? negar(credencial, recurso, naoEncontrado)
      : Effect.succeed(valor);

  const operar = <A, E>(
    credencial: CredencialGestao,
    corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) => executar(contextoDaCredencial(credencial), corpo);

  const protecaoIndisponivel = () =>
    Effect.fail(
      new ORPCError("PROTECAO_WEBHOOK_INDISPONIVEL", {
        ...errosSegredoWebhook.PROTECAO_WEBHOOK_INDISPONIVEL,
        defined: true,
      }),
    );

  const r = integracoesContrato;
  return {
    receberSinal: comChaveApi(r.receberSinal).handler(
      ({ context, input, errors }) => {
        const credencial: CredencialGestao = {
          tipo: "chave-api",
          contexto: context,
        };
        return Effect.runPromise(
          (context.escopos.includes(integracoesEscoposApi.sinais)
            ? Effect.void
            : negar(
                credencial,
                integracoesContrato.receberSinal[marcaAuditoria].recurso,
                () => errors.SEM_PERMISSAO(),
              )
          ).pipe(
            Effect.andThen(
              operar(credencial, (tx) =>
                Effect.gen(function* () {
                  const id = eventoDominioIdSchema.parse(crypto.randomUUID());
                  const recebidoEm = new Date(
                    yield* Clock.currentTimeMillis,
                  ).toISOString();
                  const payload = {
                    ...input,
                    origem: {
                      tipo: "integracao",
                      chaveApiId: context.chaveApiId,
                    },
                  } satisfies Extract<
                    Extract<
                      EventoDaEmpresa,
                      { tipo: "sinal.recebido" }
                    >["payload"],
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
              ),
            ),
          ),
        );
      },
    ),

    destinos: {
      listar: comSessaoOuChaveApi(r.destinos.listar).handler(
        ({ context: { credencial }, errors }) =>
          Effect.runPromise(
            exigirPermissao(
              credencial,
              "ler",
              integracoesContrato.destinos.listar[marcaAuditoria].recurso,
              () => errors.SEM_PERMISSAO(),
            ).pipe(Effect.andThen(operar(credencial, listarDestinos))),
          ),
      ),
      cadastrar: autenticada(r.destinos.cadastrar).handler(
        ({ context, input, errors }) => {
          const credencial: CredencialGestao = {
            tipo: "sessao",
            contexto: context,
          };
          return Effect.runPromise(
            exigirPermissao(
              credencial,
              "gerenciar",
              integracoesContrato.destinos.cadastrar[marcaAuditoria].recurso,
              () => errors.SEM_PERMISSAO(),
            ).pipe(
              Effect.andThen(
                operar(credencial, (tx) =>
                  cadastrarDestino(tx, context.empresaId, input, protecao).pipe(
                    Effect.catchTag(
                      "ProtecaoWebhookIndisponivel",
                      protecaoIndisponivel,
                    ),
                  ),
                ),
              ),
            ),
          );
        },
      ),
      rotacionarSegredo: autenticada(r.destinos.rotacionarSegredo).handler(
        ({ context, input, errors }) => {
          const credencial: CredencialGestao = {
            tipo: "sessao",
            contexto: context,
          };
          const recurso =
            integracoesContrato.destinos.rotacionarSegredo[marcaAuditoria]
              .recurso;
          return Effect.runPromise(
            Effect.gen(function* () {
              yield* exigirPermissao(credencial, "gerenciar", recurso, () =>
                errors.SEM_PERMISSAO(),
              );
              const [destino] = yield* operar(credencial, (tx) =>
                rotacionarSegredoDestino(
                  tx,
                  context.empresaId,
                  input.destinoId,
                  input.segredo,
                  protecao,
                ).pipe(
                  Effect.catchTag(
                    "ProtecaoWebhookIndisponivel",
                    protecaoIndisponivel,
                  ),
                ),
              );
              return yield* encontrado(credencial, recurso, destino, () =>
                errors.NAO_ENCONTRADO(),
              );
            }),
          );
        },
      ),
      alterarEventos: comSessaoOuChaveApi(r.destinos.alterarEventos).handler(
        ({ context: { credencial }, input, errors }) => {
          const recurso =
            integracoesContrato.destinos.alterarEventos[marcaAuditoria].recurso;
          return Effect.runPromise(
            Effect.gen(function* () {
              yield* exigirPermissao(credencial, "gerenciar", recurso, () =>
                errors.SEM_PERMISSAO(),
              );
              const [destino] = yield* operar(credencial, (tx) =>
                alterarEventosDestino(tx, input.destinoId, input.eventos),
              );
              return yield* encontrado(credencial, recurso, destino, () =>
                errors.NAO_ENCONTRADO(),
              );
            }),
          );
        },
      ),
      remover: comSessaoOuChaveApi(r.destinos.remover).handler(
        ({ context: { credencial }, input, errors }) => {
          const recurso =
            integracoesContrato.destinos.remover[marcaAuditoria].recurso;
          return Effect.runPromise(
            Effect.gen(function* () {
              yield* exigirPermissao(credencial, "gerenciar", recurso, () =>
                errors.SEM_PERMISSAO(),
              );
              const [destino] = yield* operar(credencial, (tx) =>
                removerDestino(tx, input.destinoId),
              );
              return yield* encontrado(credencial, recurso, destino, () =>
                errors.NAO_ENCONTRADO(),
              );
            }),
          );
        },
      ),
    },
    entregas: comSessaoOuChaveApi(r.entregas).handler(
      ({ context: { credencial }, input, errors }) => {
        const recurso = integracoesContrato.entregas[marcaAuditoria].recurso;
        return Effect.runPromise(
          Effect.gen(function* () {
            yield* exigirPermissao(credencial, "ler", recurso, () =>
              errors.SEM_PERMISSAO(),
            );
            const entregas = yield* operar(credencial, (tx) =>
              historicoDestino(tx, input.destinoId),
            );
            return yield* encontrado(credencial, recurso, entregas, () =>
              errors.NAO_ENCONTRADO(),
            );
          }),
        );
      },
    ),
  };
};
