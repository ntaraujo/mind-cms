import type { ContractRouterClient } from "@orpc/contract";

import { conteudoContrato } from "./conteudo";
import { identidadeContrato } from "./identidade";
import { progressoContrato } from "./progresso";
import { recomendacaoContrato } from "./recomendacao";

export * from "./contexto";
export * from "./conteudo";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./progresso";
export * from "./recomendacao";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  conteudo: conteudoContrato,
  progresso: progressoContrato,
  recomendacao: recomendacaoContrato,
};

export type Contrato = typeof contrato;

/** O que a UI usa: o contrato visto como cliente, sem saber quem o implementa. */
export type ClienteContrato = ContractRouterClient<Contrato>;
