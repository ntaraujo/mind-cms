import { configuracaoContrato } from "./configuracao";
import { identidadeContrato } from "./identidade";

export * from "./configuracao";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  configuracao: configuracaoContrato,
};

export type Contrato = typeof contrato;
