import { midiaContrato } from "./midia";
import { identidadeContrato } from "./identidade";
import { empresasContrato } from "./empresas";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";
export * from "./empresas";

export * from "./midia";

export const contrato = {
  identidade: identidadeContrato,
  empresas: empresasContrato,
  midia: midiaContrato,
};

export type Contrato = typeof contrato;
