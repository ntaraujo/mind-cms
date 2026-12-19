import { identidadeContrato } from "./identidade";
import { empresasContrato } from "./empresas";

export * from "./auditoria";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";
export * from "./empresas";

export const contrato = {
  identidade: identidadeContrato,
  empresas: empresasContrato,
};

export type Contrato = typeof contrato;
