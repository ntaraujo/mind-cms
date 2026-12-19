import type {
  ContextoAutenticado,
  ContextoChaveApi,
  RotaImplementavel,
} from "@mind/contrato";
import { implement } from "@orpc/server";

export interface ResolvedorContextos {
  readonly autenticado: () =>
    ContextoAutenticado | null | Promise<ContextoAutenticado | null>;
  readonly chaveApi: () =>
    ContextoChaveApi | null | Promise<ContextoChaveApi | null>;
}

export const criarDefinidores = (resolver: ResolvedorContextos) => ({
  publica: <T extends RotaImplementavel<"publico">>(rota: T) =>
    implement(rota).$context<Record<never, never>>(),

  autenticada: <T extends RotaImplementavel<"autenticado">>(rota: T) =>
    implement(rota)
      .$context<Record<never, never>>()
      .use(async ({ errors, next }) => {
        const contexto = await resolver.autenticado();
        if (contexto === null) {
          throw errors.NAO_AUTENTICADO();
        }
        return next({ context: contexto });
      }),

  comChaveApi: <T extends RotaImplementavel<"chave-api">>(rota: T) =>
    implement(rota)
      .$context<Record<never, never>>()
      .use(async ({ errors, next }) => {
        const contexto = await resolver.chaveApi();
        if (contexto === null) {
          throw errors.NAO_AUTENTICADO();
        }
        return next({ context: contexto });
      }),
});
