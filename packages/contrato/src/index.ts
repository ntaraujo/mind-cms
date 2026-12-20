import { metricasContrato } from "./metricas";
import { empresasContrato } from "./empresas";
import { identidadeContrato } from "./identidade";
import { privacidadeContrato } from "./privacidade";

export * from "./agendamento";
export * from "./empresas";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./rota";
export * from "./privacidade";
export * from "./mascaramento-privacidade";
export * from "./prazos-privacidade";
export * from "./explicacao-privacidade";

export const contrato = {
  metricas: metricasContrato,
  empresas: empresasContrato,
  identidade: identidadeContrato,
  privacidade: privacidadeContrato,
};

export type Contrato = typeof contrato;
