import { identidadeContrato } from "./identidade";

export * from "./conteudo";
export * from "./conteudo-gestao";
export * from "./eventos-ao-vivo";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
};

export type Contrato = typeof contrato;
