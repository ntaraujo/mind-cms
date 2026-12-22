import type {
  EventoDominio,
  ClienteContrato,
  EntradaAuditoriaServico,
  ContextoAutenticado,
  ContextoChaveApi,
  ContextoInicialServico,
  ContextoServico,
  CredencialGestao,
  AnySchema,
  ContractProcedure,
  Meta,
  RotaMarcada,
} from "@mind/contrato";
import {
  FalhaNegacaoAuditada,
  errosBase,
  marcaAuditoria,
  eventoDominioIdSchema,
} from "@mind/contrato";
import { implement, type MiddlewareNextFn, ORPCError } from "@orpc/server";
import { Effect } from "effect";
import type { BancoComContexto } from "../banco/servico";

/**
 * Resolve o contexto da chamada. A falha na resolução é um erro do contrato
 * já decidido (com a causa original); "não há contexto" é `null`.
 */
export interface ResolvedorContextos {
  readonly autenticado: () => Effect.Effect<
    ContextoAutenticado | null,
    ORPCError<string, unknown>
  >;
  readonly chaveApi: () => Effect.Effect<
    ContextoChaveApi | null,
    ORPCError<string, unknown>
  >;
  readonly servico: (capacidade: object) => ContextoServico | null;
}

/**
 * Autoriza um acesso: permitido segue; negado registra a auditoria e falha
 * com `SEM_PERMISSAO`. A falha do registro sobe com a causa original.
 */
export type AutorizarAcesso = (
  contexto: ContextoAutenticado,
  politica: RotaMarcada<"autenticado">[typeof marcaAuditoria] & {
    readonly negativa: "dominio";
  },
  permitido: boolean,
) => Effect.Effect<void, ORPCError<string, unknown>>;

/**
 * Fronteira com o oRPC: o próximo passo devolve um valor ou uma Promise. A
 * falha dele (o erro do handler) passa como está, com a causa original.
 */
const seguir = <T>(proximo: () => T | PromiseLike<T>) =>
  Effect.tryPromise({
    try: () => Promise.resolve(proximo()),
    catch: (causa) => causa,
  });

/** Segue quando a condição vale; senão falha com o erro dado. */
export const exigir = <F>(
  condicao: boolean,
  falha: () => F,
): Effect.Effect<void, F> => (condicao ? Effect.void : Effect.fail(falha()));

/**
 * O contexto resolvido ou a falha dada quando não há contexto (por exemplo,
 * `NAO_AUTENTICADO`).
 */
const exigirContexto = <C, E, F>(
  resolucao: Effect.Effect<C | null, E>,
  semContexto: () => F,
) =>
  Effect.flatMap(resolucao, (contexto) =>
    contexto === null ? Effect.fail(semContexto()) : Effect.succeed(contexto),
  );

/**
 * Middleware oRPC que exige a sessão: segue com o contexto autenticado ou
 * falha com `NAO_AUTENTICADO`; a falha da resolução sobe com a causa.
 */
export const exigirSessao =
  (resolver: ResolvedorContextos) =>
  <F, O>({
    errors,
    next,
  }: {
    readonly errors: { readonly NAO_AUTENTICADO: () => F };
    readonly next: MiddlewareNextFn<O>;
  }) =>
    Effect.runPromise(
      exigirContexto(resolver.autenticado(), () =>
        errors.NAO_AUTENTICADO(),
      ).pipe(
        Effect.flatMap((contexto) => seguir(() => next({ context: contexto }))),
      ),
    );

export const criarNegacaoIndexacao =
  (
    cliente: (
      contexto: ContextoInicialServico,
    ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
  ) =>
  (
    { capacidadeServico }: ContextoInicialServico,
    recurso: EntradaAuditoriaServico["recurso"],
    negacao: FalhaNegacaoAuditada["negacao"],
  ) =>
    Effect.tryPromise({
      try: () =>
        cliente({ capacidadeServico })({ acao: "acesso_negado", recurso }),
      catch: (cause) =>
        new ORPCError("INTERNAL_SERVER_ERROR", {
          cause: new FalhaNegacaoAuditada(
            negacao,
            new ORPCError("FALHA_AUDITORIA_LOCAL", { cause }),
          ),
        }),
    }).pipe(Effect.andThen(Effect.fail(negacao)));

export const criarDefinidoresInternos = (resolver: ResolvedorContextos) => ({
  comServico: <
    I extends AnySchema,
    O extends AnySchema,
    E extends typeof errosBase,
    M extends Meta,
  >(
    rota: ContractProcedure<I, O, E, M> & RotaMarcada<"servico">,
  ) =>
    implement(rota)
      .$context<ContextoInicialServico>()
      .use(({ context, errors, next }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const servico =
              context.capacidadeServico === null
                ? null
                : resolver.servico(context.capacidadeServico);
            if (servico === null) {
              return yield* Effect.fail(errors.NAO_AUTENTICADO());
            }
            return yield* seguir(() => next({ context: servico }));
          }),
        ),
      ),
  publica: <
    I extends AnySchema,
    O extends AnySchema,
    E extends typeof errosBase,
    M extends Meta,
  >(
    rota: ContractProcedure<I, O, E, M> & RotaMarcada<"publico">,
  ) => implement(rota).$context<ContextoInicialServico>(),
});
const registrarAcesso = (
  abrirBanco: Effect.Effect<BancoComContexto>,
  empresaId: ContextoAutenticado["empresaId"],
  payload: Extract<
    EventoDominio,
    { tipo: "auditoria.registro_solicitado" }
  >["payload"],
) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const banco = yield* abrirBanco;
      yield* banco.executar({ empresaId, usuarioId: payload.usuarioId }, (tx) =>
        tx.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "auditoria.registro_solicitado",
          versao: 1,
          empresa: empresaId,
          ocorridoEm: new Date().toISOString(),
          payload,
        }),
      );
    }),
  );
};
const falhaDoRegistro =
  (negacao: Error) =>
  <E>(erro: E) =>
    new ORPCError("INTERNAL_SERVER_ERROR", {
      cause: new AggregateError(
        [negacao, erro],
        "Falha ao auditar acesso negado",
      ),
    });

export const recusarComAuditoria = <F extends Error, E, R>(
  negacao: F,
  registrar: Effect.Effect<void, E, R>,
) =>
  registrar.pipe(
    Effect.mapError(falhaDoRegistro(negacao)),
    Effect.andThen(Effect.fail(negacao)),
  );

export const criarAutorizacao =
  (abrirBanco: Effect.Effect<BancoComContexto>): AutorizarAcesso =>
  (contexto, { recurso, leitura }, permitido) => {
    const { empresaId, usuarioId } = contexto;
    if (!permitido)
      return recusarComAuditoria(
        new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO),
        registrarAcesso(abrirBanco, empresaId, {
          usuarioId,
          recurso,
          acao: "acesso_negado",
        }),
      );
    if (leitura !== "autorizacao") return Effect.void;
    return registrarAcesso(abrirBanco, empresaId, {
      usuarioId,
      recurso,
      acao: "leitura_sensivel",
    }).pipe(
      Effect.mapError(
        (cause) => new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
      ),
    );
  };

export const criarDefinidores = (
  resolver: ResolvedorContextos,
  abrirBanco: Effect.Effect<BancoComContexto>,
) => {
  const auditar = (
    contexto: ContextoAutenticado | ContextoChaveApi,
    rota: RotaMarcada<"autenticado" | "chave-api" | "sessao-ou-chave-api">,
  ) => {
    const { negativa, recurso } = rota[marcaAuditoria];
    return <A, E>(operacao: Effect.Effect<A, E>) =>
      Effect.gen(function* () {
        if (negativa === "dominio") return yield* operacao;
        return yield* operacao.pipe(
          Effect.tapError((causa) => {
            if (!(causa instanceof ORPCError) || causa.code !== "SEM_PERMISSAO")
              return Effect.void;
            return registrarAcesso(abrirBanco, contexto.empresaId, {
              usuarioId: "usuarioId" in contexto ? contexto.usuarioId : null,
              recurso,
              acao: "acesso_negado",
            }).pipe(Effect.mapError(falhaDoRegistro(causa)));
          }),
        );
      });
  };
  return {
    ...criarDefinidoresInternos(resolver),
    autenticada: <
      I extends AnySchema,
      O extends AnySchema,
      E extends typeof errosBase,
      M extends Meta,
    >(
      rota: ContractProcedure<I, O, E, M> & RotaMarcada<"autenticado">,
    ) =>
      implement(rota)
        .$context<ContextoInicialServico>()
        .use(({ errors, next }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const contexto = yield* resolver.autenticado();
              if (contexto === null) {
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              }
              const politica = rota[marcaAuditoria];
              if (politica.leitura === "borda") {
                yield* registrarAcesso(abrirBanco, contexto.empresaId, {
                  usuarioId: contexto.usuarioId,
                  acao: "leitura_sensivel",
                  recurso: politica.recurso,
                }).pipe(
                  Effect.mapError(
                    (cause) =>
                      new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
                  ),
                );
              }
              return yield* seguir(() => next({ context: contexto })).pipe(
                auditar(contexto, rota),
              );
            }),
          ),
        ),

    comChaveApi: <
      I extends AnySchema,
      O extends AnySchema,
      E extends typeof errosBase,
      M extends Meta,
    >(
      rota: ContractProcedure<I, O, E, M> & RotaMarcada<"chave-api">,
    ) =>
      implement(rota)
        .$context<ContextoInicialServico>()
        .use(({ errors, next }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const contexto = yield* resolver.chaveApi();
              if (contexto === null) {
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              }
              return yield* seguir(() => next({ context: contexto })).pipe(
                auditar(contexto, rota),
              );
            }),
          ),
        ),

    comSessaoOuChaveApi: <
      I extends AnySchema,
      O extends AnySchema,
      E extends typeof errosBase,
      M extends Meta,
    >(
      rota: ContractProcedure<I, O, E, M> & RotaMarcada<"sessao-ou-chave-api">,
    ) =>
      implement(rota)
        .$context<ContextoInicialServico>()
        .use(({ errors, next }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const credencial = yield* Effect.gen(function* () {
                const chave = yield* resolver.chaveApi();
                if (chave !== null) {
                  const porChave: CredencialGestao = {
                    tipo: "chave-api",
                    contexto: chave,
                  };
                  return porChave;
                }
                const sessao = yield* resolver.autenticado();
                if (sessao !== null) {
                  const porSessao: CredencialGestao = {
                    tipo: "sessao",
                    contexto: sessao,
                  };
                  return porSessao;
                }
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              });
              return yield* seguir(() =>
                next({ context: { credencial } }),
              ).pipe(auditar(credencial.contexto, rota));
            }),
          ),
        ),
  };
};
