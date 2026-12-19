import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { identidadeContrato } from "./identidade";

export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./eventos-ao-vivo";
export * from "./ids";
export * from "./identidade";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  eventosAoVivo: eventosAoVivoContrato,
};

export type Contrato = typeof contrato;
