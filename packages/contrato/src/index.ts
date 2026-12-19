import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  metricas: metricasContrato,
};

export type Contrato = typeof contrato;
