import { midiaContrato } from "./midia";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { empresasContrato } from "./empresas";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./rota";
export * from "./empresas";

export * from "./midia";

export const contrato = {
  identidade: identidadeContrato,
  metricas: metricasContrato,
  empresas: empresasContrato,
  midia: midiaContrato,
};

export type Contrato = typeof contrato;
