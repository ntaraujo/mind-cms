import { configuracaoContrato } from "./configuracao";
import { identidadeContrato } from "./identidade";
import { empresasContrato } from "./empresas";

export * from "./configuracao";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";
export * from "./empresas";

export const contrato = {
  identidade: identidadeContrato,
  configuracao: configuracaoContrato,
  empresas: empresasContrato,
};

export type Contrato = typeof contrato;
