import {
  oc,
  type AnySchema,
  type ContractProcedure,
  type Meta,
} from "@orpc/contract";

import type { ContextoAutenticado, ContextoChaveApi } from "./contexto";
import { errosBase } from "./erros";
import type { EventoDominio } from "./eventos";

export const requisitosContexto = [
  "publico",
  "autenticado",
  "chave-api",
  "sessao-ou-chave-api",
  "indexacao-conteudo",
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
  readonly "indexacao-conteudo": EventoPublicacaoParaIndice;
}
export type EventoPublicacaoParaIndice = Extract<
  EventoDominio,
  { tipo: "aula.publicada" | "documento_apoio.publicado" }
>;
export interface ContextoIndexacaoConteudo {
  readonly publicacaoParaIndexacao: EventoPublicacaoParaIndice | null;
}
export type ContextoRequisitado<R extends RequisitoContexto> =
  ContextosPorRequisito[R];

export const marcaRequisitoContexto: unique symbol = Symbol(
  "mind.requisitoContexto",
);

export interface RotaMarcada<R extends RequisitoContexto> {
  readonly [marcaRequisitoContexto]: R;
}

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

export const rota = <R extends RequisitoContexto, T extends object>(
  requisito: R,
  construir: (base: BaseDaRota) => T,
): T & RotaMarcada<R> =>
  Object.assign(construir(baseDaRota(requisito)), {
    [marcaRequisitoContexto]: requisito,
  });

export const rotaPublica = <T extends object>(
  construir: (base: BaseDaRota) => T,
) => rota("publico", construir);

export const rotaAutenticada = <T extends object>(
  construir: (base: BaseDaRota) => T,
) => rota("autenticado", construir);

export const rotaChaveApi = <T extends object>(
  construir: (base: BaseDaRota) => T,
) => rota("chave-api", construir);

export type CredencialGestao =
  | { readonly tipo: "sessao"; readonly contexto: ContextoAutenticado }
  | { readonly tipo: "chave-api"; readonly contexto: ContextoChaveApi };

export const rotaSessaoOuChaveApi = <T extends object>(
  construir: (base: BaseDaRota) => T,
) => rota("sessao-ou-chave-api", construir);
