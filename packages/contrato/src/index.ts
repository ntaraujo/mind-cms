import type { ContractRouterClient } from "@orpc/contract";

import { bemEstarContrato } from "./bem-estar";
import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { notificacoesContrato } from "./notificacoes";
import { tutorContrato } from "./tutor";
import { conteudoContrato } from "./conteudo";
import { configuracaoContrato } from "./configuracao";
import { configuracaoAtribuicoesContrato } from "./configuracao-atribuicoes";
import { empresasContrato } from "./empresas";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";
import { midiaContrato } from "./midia";
import { privacidadeContrato } from "./privacidade";
import { progressoContrato } from "./progresso";
import { recomendacaoContrato } from "./recomendacao";

export * from "./configuracao";
export * from "./configuracao-atribuicoes";
export * from "./agendamento";
export * from "./bem-estar";
export * from "./notificacoes";
export * from "./tutor";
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
  configuracao: { ...configuracaoContrato, ...configuracaoAtribuicoesContrato },
  identidade: identidadeContrato,
  empresas: empresasContrato,
  metricas: metricasContrato,
  privacidade: privacidadeContrato,
  midia: midiaContrato,
  conteudo: conteudoContrato,
  progresso: progressoContrato,
  recomendacao: recomendacaoContrato,
  bemEstar: bemEstarContrato,
  notificacoes: notificacoesContrato,
  eventosAoVivo: eventosAoVivoContrato,
  tutor: tutorContrato,
};

export type Contrato = typeof contrato;

/** O cliente público é inferido do contrato completo. */
export type ClienteContrato = ContractRouterClient<Contrato>;
