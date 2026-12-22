import {
  oc,
  type AnySchema,
  type ContractProcedure,
  type Meta,
} from "@orpc/contract";

import type {
  ContextoAutenticado,
  ContextoChaveApi,
  ContextoServico,
} from "./contexto";
import { errosBase } from "./erros";

export type { AnySchema, ContractProcedure, Meta } from "@orpc/contract";

export const requisitosContexto = [
  "publico",
  "autenticado",
  "chave-api",
  "sessao-ou-chave-api",
  "servico",
  "transacao-titular",
] as const;
export type RequisitoContexto = (typeof requisitosContexto)[number];

export interface MetadadoRota {
  readonly contexto: RequisitoContexto;
}

export interface ContextosPorRequisito {
  readonly publico: Record<never, never>;
  readonly autenticado: ContextoAutenticado;
  readonly "chave-api": ContextoChaveApi;
  readonly "sessao-ou-chave-api": CredencialGestao;
  readonly servico: ContextoServico;
  readonly "transacao-titular": Pick<
    ContextoAutenticado,
    "empresaId" | "usuarioId"
  >;
}
export type ContextoRequisitado<R extends RequisitoContexto> =
  ContextosPorRequisito[R];

export const marcaRequisitoContexto: unique symbol = Symbol(
  "mind.requisitoContexto",
);

export const marcaAuditoria: unique symbol = Symbol("mind.auditoria");

type PoliticaCredencial = {
  readonly negativa: "borda" | "dominio";
  readonly leitura: "borda" | "dominio" | "autorizacao" | "nao-sensivel";
  readonly recurso: `${string}.${string}`;
};

type PoliticaServico =
  | {
      readonly negativa: "dominio";
      readonly leitura: "dominio" | "nao-sensivel";
      readonly recurso: Exclude<
        import("./privacidade").EntradaAuditoriaServico["recurso"],
        import("./privacidade").LeituraConsumidor["recurso"]
      >;
    }
  | {
      readonly negativa: "terminal";
      readonly leitura: "nao-sensivel";
      readonly recurso: "privacidade.registrarAuditoriaServico";
    };

type AuditoriaPorContexto = {
  readonly autenticado: PoliticaCredencial;
  readonly "chave-api": PoliticaCredencial & {
    readonly leitura: "nao-sensivel";
  };
  readonly "sessao-ou-chave-api": PoliticaCredencial & {
    readonly leitura: "nao-sensivel";
  };
  readonly servico: PoliticaServico;
  readonly publico: {
    readonly negativa: "sem-credencial";
    readonly leitura: "publica";
    readonly recurso: `${string}.${string}`;
  };
  readonly "transacao-titular": {
    readonly negativa: "chamador";
    readonly leitura: "chamador";
    readonly recurso:
      | "privacidade.verificarConsentimentoCheckin"
      | "privacidade.verificarTitularAtivo";
  };
};

export interface RotaMarcada<
  R extends RequisitoContexto,
  P extends AuditoriaPorContexto[R] = AuditoriaPorContexto[R],
> {
  readonly [marcaRequisitoContexto]: R;
  readonly [marcaAuditoria]: P;
}

export type RotasComAuditoriaPropria = {
  readonly [nome: string]:
    | (RotaMarcada<"autenticado"> & {
        readonly [marcaAuditoria]: {
          readonly negativa: "dominio";
          readonly leitura: "dominio" | "nao-sensivel";
        };
      })
    | RotaMarcada<"servico">;
};

export type RequisitoDaRota<T> = T extends RotaMarcada<infer R> ? R : never;

export type RotaContrato = ContractProcedure<
  AnySchema,
  AnySchema,
  typeof errosBase,
  Meta
>;

export type RotaImplementavel<R extends RequisitoContexto> = RotaContrato &
  RotaMarcada<R>;

const rotaBase = oc.errors(errosBase);

const baseDaRota = (requisito: RequisitoContexto) =>
  rotaBase.meta({ contexto: requisito } satisfies MetadadoRota);

export type BaseDaRota = ReturnType<typeof baseDaRota>;

const rota =
  <R extends RequisitoContexto>(requisito: R) =>
  <const P extends AuditoriaPorContexto[R], T extends object>(
    auditoria: P,
    construir: (base: BaseDaRota) => T,
  ): T & RotaMarcada<R, P> =>
    Object.assign(construir(baseDaRota(requisito)), {
      [marcaRequisitoContexto]: requisito,
      [marcaAuditoria]: auditoria,
    });

export const rotaPublica = rota("publico");
export const rotaAutenticada = rota("autenticado");
export const rotaChaveApi = rota("chave-api");
export const rotaServico = rota("servico");
export const rotaTransacaoTitular = rota("transacao-titular");
export const rotaSessaoOuChaveApi = rota("sessao-ou-chave-api");

export type CredencialGestao =
  | { readonly tipo: "sessao"; readonly contexto: ContextoAutenticado }
  | { readonly tipo: "chave-api"; readonly contexto: ContextoChaveApi };
