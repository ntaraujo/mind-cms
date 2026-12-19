import { identidadeContrato } from "./identidade";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";
export * from "./privacidade";
export * from "./mascaramento-privacidade";
export * from "./prazos-privacidade";
export * from "./explicacao-privacidade";

export const contrato = {
  identidade: identidadeContrato,
};

export type Contrato = typeof contrato;
