import { configuracaoContrato } from "./configuracao";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { empresasContrato } from "./empresas";

export * from "./configuracao";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./rota";
export * from "./empresas";

export const contrato = {
  identidade: identidadeContrato,
  configuracao: configuracaoContrato,
  metricas: metricasContrato,
  empresas: empresasContrato,
};

export type Contrato = typeof contrato;
