import { identidadeContrato } from "./identidade";
import { midiaContrato } from "./midia";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./midia";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  midia: midiaContrato,
};

export type Contrato = typeof contrato;
