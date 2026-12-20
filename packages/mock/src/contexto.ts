import type {
  ContextoAutenticado,
  ContextoChaveApi,
  CredencialGestao,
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

  comSessaoOuChaveApi: <T extends RotaImplementavel<"sessao-ou-chave-api">>(
    rota: T,
  ) =>
    implement(rota)
      .$context<Record<never, never>>()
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
