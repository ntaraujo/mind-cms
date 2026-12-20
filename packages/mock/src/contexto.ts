import type {
  ContextoAutenticado,
  ContextoChaveApi,
  RotaImplementavel,
} from "@mind/contrato";
import { implement } from "@orpc/server";

export interface ResolvedorContextos {
  readonly autenticado: () => ContextoAutenticado | null;
  readonly chaveApi: () => ContextoChaveApi | null;
}

export type Definidores = ReturnType<typeof criarDefinidores>;

export const criarDefinidores = (resolver: ResolvedorContextos) => ({
  publica: <T extends RotaImplementavel<"publico">>(rota: T) =>
    implement(rota).$context<Record<never, never>>(),

  autenticada: <T extends RotaImplementavel<"autenticado">>(rota: T) =>
    implement(rota)
      .$context<Record<never, never>>()
      .use(({ errors, next }) => {
        const contexto = resolver.autenticado();
        if (contexto === null) {
          throw errors.NAO_AUTENTICADO();
        }
        return next({ context: contexto });
      }),

  comChaveApi: <T extends RotaImplementavel<"chave-api">>(rota: T) =>
    implement(rota)
      .$context<Record<never, never>>()
      .use(({ errors, next }) => {
        const contexto = resolver.chaveApi();
        if (contexto === null) {
          throw errors.NAO_AUTENTICADO();
        }
        return next({ context: contexto });
      }),
});
