import type { ContractRouterClient } from "@orpc/contract";

import { bemEstarContrato } from "./bem-estar";
import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { notificacoesContrato } from "./notificacoes";
import { qualidadeTutorContrato } from "./avaliacao-tutor";
import { tutorContrato } from "./tutor";
import { conteudoContrato } from "./conteudo";
import {
  conteudoGestaoContrato,
  conteudoVersoesContrato,
} from "./conteudo-gestao";
import { configuracaoContrato } from "./configuracao";
import { empresasContrato } from "./empresas";
import { identidadeContrato } from "./identidade";
import { integracoesContrato } from "./integracoes";
import { metricasContrato } from "./metricas";
import { midiaContrato } from "./midia";
import { privacidadeContrato } from "./privacidade";
import { progressoContrato } from "./progresso";
import { recomendacaoContrato } from "./recomendacao";

export * from "./configuracao";
export * from "./agendamento";
export * from "./bem-estar";
export * from "./notificacoes";
export * from "./tutor";
export * from "./avaliacao-tutor";
export * from "./conteudo";
export * from "./conteudo-gestao";
export * from "./contexto";
export * from "./empresas";
export * from "./erros";
export * from "./eventos";
export * from "./eventos-ao-vivo";
export * from "./explicacao-privacidade";
export * from "./ids";
export * from "./identidade";
export * from "./integracoes";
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
  integracoes: integracoesContrato,
  empresas: empresasContrato,
  metricas: metricasContrato,
  privacidade: privacidadeContrato,
  midia: midiaContrato,
  conteudo: conteudoContrato,
  conteudoGestao: conteudoGestaoContrato,
  conteudoVersoes: conteudoVersoesContrato,
  progresso: progressoContrato,
  recomendacao: recomendacaoContrato,
  bemEstar: bemEstarContrato,
  notificacoes: notificacoesContrato,
  eventosAoVivo: eventosAoVivoContrato,
  tutor: tutorContrato,
  qualidadeTutor: qualidadeTutorContrato,
};

export type Contrato = typeof contrato;

/** O cliente público é inferido do contrato completo. */
export interface ClienteContrato extends ContractRouterClient<Contrato> {}
