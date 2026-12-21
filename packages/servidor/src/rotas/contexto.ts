import type {
  ContextoAutenticado,
  ContextoChaveApi,
  ContextoInicialServico,
  ContextoServico,
  CredencialGestao,
  AnySchema,
  ContractProcedure,
  Meta,
  RotaMarcada,
  errosBase,
} from "@mind/contrato";
import {
  implement,
  type MiddlewareNextFn,
  type MiddlewareResult,
  type ORPCError,
} from "@orpc/server";
import { Effect } from "effect";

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
  recurso: string,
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
  }): Promise<Awaited<MiddlewareResult<ContextoAutenticado, O>>> =>
    Effect.runPromise(
      exigirContexto(resolver.autenticado(), () =>
        errors.NAO_AUTENTICADO(),
      ).pipe(
        Effect.flatMap((contexto) => seguir(() => next({ context: contexto }))),
      ),
    );

export const criarDefinidores = (resolver: ResolvedorContextos) => ({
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
            return yield* seguir(() => next({ context: contexto }));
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
            return yield* seguir(() => next({ context: contexto }));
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
            return yield* seguir(() => next({ context: { credencial } }));
          }),
        ),
      ),
});
