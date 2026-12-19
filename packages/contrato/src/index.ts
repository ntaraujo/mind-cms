import { identidadeContrato } from "./identidade";
import { progressoContrato } from "./progresso";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./progresso";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  progresso: progressoContrato,
};

export type Contrato = typeof contrato;
