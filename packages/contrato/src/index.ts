import type { ContractRouterClient } from "@orpc/contract";

import { bemEstarContrato } from "./bem-estar";
import { conteudoContrato } from "./conteudo";
import { empresasContrato } from "./empresas";
import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { midiaContrato } from "./midia";
import { notificacoesContrato } from "./notificacoes";
import { privacidadeContrato } from "./privacidade";
import { progressoContrato } from "./progresso";
import { recomendacaoContrato } from "./recomendacao";
import { tutorContrato } from "./tutor";

export * from "./agendamento";
export * from "./bem-estar";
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
export * from "./notificacoes";
export * from "./prazos-privacidade";
export * from "./privacidade";
export * from "./progresso";
export * from "./recomendacao";
export * from "./rota";
export * from "./tutor";

export const contrato = {
  identidade: identidadeContrato,
  empresas: empresasContrato,
  metricas: metricasContrato,
  privacidade: privacidadeContrato,
  midia: midiaContrato,
  conteudo: conteudoContrato,
  progresso: progressoContrato,
  recomendacao: recomendacaoContrato,
  tutor: tutorContrato,
  eventosAoVivo: eventosAoVivoContrato,
  bemEstar: bemEstarContrato,
  notificacoes: notificacoesContrato,
};

export type Contrato = typeof contrato;

/** O cliente tipado do contrato, o que a UI usa contra qualquer implementação. */
export type ClienteContrato = ContractRouterClient<Contrato>;
