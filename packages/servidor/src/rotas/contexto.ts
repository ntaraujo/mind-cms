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
  readonly autenticado: () =>
    ContextoAutenticado | null | Promise<ContextoAutenticado | null>;
  readonly chaveApi: () =>
    ContextoChaveApi | null | Promise<ContextoChaveApi | null>;
  readonly servico: (capacidade: object) => ContextoServico | null;
}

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
      .use(async ({ errors, next }) => {
        const contexto = await resolver.autenticado();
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
      .use(async ({ errors, next }) => {
        const contexto = await resolver.chaveApi();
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
      .use(async ({ errors, next }) => {
        const credencial = async (): Promise<CredencialGestao> => {
          const chave = await resolver.chaveApi();
          if (chave !== null) {
            return { tipo: "chave-api", contexto: chave };
          }
          const sessao = await resolver.autenticado();
          if (sessao !== null) {
            return { tipo: "sessao", contexto: sessao };
          }
          throw errors.NAO_AUTENTICADO();
        };
        return next({ context: { credencial: await credencial() } });
      }),
});
