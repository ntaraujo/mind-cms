import { identidadeContrato } from "./identidade";

export * from "./auditoria";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
};

export type Contrato = typeof contrato;
