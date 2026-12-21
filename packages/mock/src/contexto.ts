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
import { implement } from "@orpc/server";

export interface ResolvedorContextos {
  readonly autenticado: () => ContextoAutenticado | null;
  readonly chaveApi: () => ContextoChaveApi | null;
  readonly servico: (capacidade: object) => ContextoServico | null;
}

export type Definidores = ReturnType<typeof criarDefinidores>;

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
      .use(({ context, errors, next }) => {
        if (context.capacidadeServico === null) throw errors.NAO_AUTENTICADO();
        const servico = resolver.servico(context.capacidadeServico);
        if (servico === null) throw errors.NAO_AUTENTICADO();
        return next({ context: servico });
      }),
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
      .use(({ errors, next }) => {
        const contexto = resolver.autenticado();
        if (contexto === null) {
          throw errors.NAO_AUTENTICADO();
        }
        return next({ context: contexto });
      }),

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
      .use(({ errors, next }) => {
        const contexto = resolver.chaveApi();
        if (contexto === null) {
          throw errors.NAO_AUTENTICADO();
        }
        return next({ context: contexto });
      }),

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
      .use(({ errors, next }) => {
        const credencial = (): CredencialGestao => {
          const chave = resolver.chaveApi();
          if (chave !== null) {
            return { tipo: "chave-api", contexto: chave };
          }
          const sessao = resolver.autenticado();
          if (sessao !== null) {
            return { tipo: "sessao", contexto: sessao };
          }
          throw errors.NAO_AUTENTICADO();
        };
        return next({ context: { credencial: credencial() } });
      }),
});
