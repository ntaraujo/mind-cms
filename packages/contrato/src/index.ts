import type { ContractRouterClient } from "@orpc/contract";

import { conteudoContrato } from "./conteudo";
import { configuracaoContrato } from "./configuracao";
import { empresasContrato } from "./empresas";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { midiaContrato } from "./midia";
import { privacidadeContrato } from "./privacidade";
import { progressoContrato } from "./progresso";
import { recomendacaoContrato } from "./recomendacao";

export * from "./configuracao";
export * from "./agendamento";
export * from "./configuracao";
export * from "./conteudo";
export * from "./contexto";
export * from "./empresas";
export * from "./erros";
export * from "./eventos";
export * from "./eventos-ao-vivo";
export * from "./explicacao-privacidade";
export * from "./ids";
export * from "./identidade";
export * from "./mascaramento-privacidade";
export * from "./metricas";
export * from "./midia";
export * from "./prazos-privacidade";
export * from "./privacidade";
export * from "./progresso";
export * from "./recomendacao";
export * from "./rota";

export const contrato = {
  configuracao: configuracaoContrato,
  identidade: identidadeContrato,
  empresas: empresasContrato,
  metricas: metricasContrato,
  privacidade: privacidadeContrato,
  midia: midiaContrato,
  conteudo: conteudoContrato,
  progresso: progressoContrato,
  recomendacao: recomendacaoContrato,
};

export type Contrato = typeof contrato;

/** O cliente tipado do contrato, o que a UI usa contra qualquer implementação. */
export type ClienteContrato = ContractRouterClient<Contrato>;
