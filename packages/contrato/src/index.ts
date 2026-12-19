import { identidadeContrato } from "./identidade";
import { progressoContrato } from "./progresso";
import { empresasContrato } from "./empresas";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./progresso";
export * from "./rota";
export * from "./empresas";

export const contrato = {
  identidade: identidadeContrato,
  progresso: progressoContrato,
  empresas: empresasContrato,
};

export type Contrato = typeof contrato;
