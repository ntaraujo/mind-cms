import { oc } from "@orpc/contract";

import type { ContextoAutenticado, ContextoChaveApi } from "./contexto";
import { errosBase } from "./erros";

export const requisitosContexto = [
  "publico",
  "autenticado",
  "chave-api",
] as const;
export type RequisitoContexto = (typeof requisitosContexto)[number];

export interface MetadadoRota {
  readonly contexto: RequisitoContexto;
}

export interface ContextosPorRequisito {
  readonly publico: undefined;
  readonly autenticado: ContextoAutenticado;
  readonly "chave-api": ContextoChaveApi;
}
export type ContextoRequisitado<R extends RequisitoContexto> =
  ContextosPorRequisito[R];

const rotaBase = oc.errors(errosBase);

export const rotaPublica = rotaBase.meta({
  contexto: "publico",
} satisfies MetadadoRota);
export const rotaAutenticada = rotaBase.meta({
  contexto: "autenticado",
} satisfies MetadadoRota);
export const rotaChaveApi = rotaBase.meta({
  contexto: "chave-api",
} satisfies MetadadoRota);
