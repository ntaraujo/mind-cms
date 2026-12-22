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
  errosBase,
} from "@mind/contrato";
import { FalhaNegacaoAuditada, marcaAuditoria } from "@mind/contrato";
import { implement, ORPCError } from "@orpc/server";
import { Effect } from "effect";
import type { SaidaEventos } from "./saida";

export interface ResolvedorContextos {
  readonly autenticado: () => ContextoAutenticado | null;
  readonly chaveApi: () => ContextoChaveApi | null;
  readonly servico: (capacidade: object) => ContextoServico | null;
}

/**
 * Fronteira com o oRPC: o próximo passo devolve um valor ou uma Promise. A
 * falha dele (o erro do handler) passa como está, com a causa original.
 */
const seguir = <T>(proximo: () => T | PromiseLike<T>) =>
  Effect.tryPromise({
    try: () => Promise.resolve(proximo()),
    catch: (causa) => causa,
  });

export type Definidores = ReturnType<typeof criarDefinidores>;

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
export const criarDefinidores = (
  resolver: ResolvedorContextos,
  saida: Pick<SaidaEventos, "registrar">,
) => {
  const registrar = (
    empresaId: ContextoAutenticado["empresaId"],
    payload: Extract<
      EventoDominio,
      { tipo: "auditoria.registro_solicitado" }
    >["payload"],
  ) =>
    Effect.sync(() => {
      saida.registrar(empresaId, new Date(), {
        tipo: "auditoria.registro_solicitado",
        payload,
      });
    });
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
            return registrar(contexto.empresaId, {
              usuarioId: "usuarioId" in contexto ? contexto.usuarioId : null,
              recurso,
              acao: "acesso_negado",
            });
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
              const contexto = resolver.autenticado();
              if (contexto === null) {
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              }
              const politica = rota[marcaAuditoria];
              if (politica.leitura === "borda") {
                yield* registrar(contexto.empresaId, {
                  usuarioId: contexto.usuarioId,
                  acao: "leitura_sensivel",
                  recurso: politica.recurso,
                });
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
              const contexto = resolver.chaveApi();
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
              const credencial = ((): CredencialGestao | null => {
                const chave = resolver.chaveApi();
                if (chave !== null)
                  return { tipo: "chave-api", contexto: chave };
                const sessao = resolver.autenticado();
                return sessao === null
                  ? null
                  : { tipo: "sessao", contexto: sessao };
              })();
              if (credencial === null) {
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              }
              return yield* seguir(() =>
                next({ context: { credencial } }),
              ).pipe(auditar(credencial.contexto, rota));
            }),
          ),
        ),
  };
};
