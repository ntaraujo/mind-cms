import type { ContractRouterClient } from "@orpc/contract";

import { conteudoContrato } from "./conteudo";
import { empresasContrato } from "./empresas";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { progressoContrato } from "./progresso";
import { recomendacaoContrato } from "./recomendacao";

export * from "./configuracao";
export * from "./conteudo";
export * from "./contexto";
export * from "./empresas";
export * from "./erros";
export * from "./eventos";
export * from "./eventos-ao-vivo";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./progresso";
export * from "./recomendacao";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  empresas: empresasContrato,
  metricas: metricasContrato,
  conteudo: conteudoContrato,
  progresso: progressoContrato,
  recomendacao: recomendacaoContrato,
};

export type Contrato = typeof contrato;

/** O cliente tipado do contrato, o que a UI usa contra qualquer implementação. */
export type ClienteContrato = ContractRouterClient<Contrato>;
