import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { empresasContrato } from "./empresas";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./eventos-ao-vivo";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./rota";
export * from "./empresas";

export const contrato = {
  identidade: identidadeContrato,
  eventosAoVivo: eventosAoVivoContrato,
  metricas: metricasContrato,
  empresas: empresasContrato,
};

export type Contrato = typeof contrato;
