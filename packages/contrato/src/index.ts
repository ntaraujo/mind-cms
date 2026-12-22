import type { ContractRouterClient } from "@orpc/contract";

import { bemEstarContrato } from "./bem-estar";
import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { notificacoesContrato } from "./notificacoes";
import { tutorContrato } from "./tutor";
import { conteudoContrato } from "./conteudo";
import { conteudoPublicacaoServicoContrato } from "./conteudo-publicacao-servico";
import { conteudoFatoServicoContrato } from "./conteudo-fato-servico";
import { midiaTutorServicoContrato } from "./midia-tutor-servico";
import {
  conteudoGestaoContrato,
  conteudoVersoesContrato,
} from "./conteudo-gestao";
import {
  configuracaoContrato,
  configuracaoServicoContrato,
} from "./configuracao";
import { empresasContrato } from "./empresas";
import { identidadeContrato } from "./identidade";
import { integracoesContrato } from "./integracoes";
import { metricasContrato } from "./metricas";
import { midiaContrato } from "./midia";
import { privacidadeContrato } from "./privacidade";
import { privacidadeServicoContrato } from "./privacidade-servico";
import { progressoContrato } from "./progresso";
import { progressoServicoContrato } from "./progresso-servico";
import { recomendacaoContrato } from "./recomendacao";
import { qualidadeTutorContrato } from "./qualidade-tutor";

export * from "./avaliacao-tutor";
export * from "./configuracao";
export * from "./agendamento";
export * from "./agenda-demonstracao";
export * from "./bem-estar";
export * from "./notificacoes";
export * from "./tutor";
export * from "./vinculo-servico";
export * from "./conteudo";
export * from "./conteudo-gestao";
export * from "./conteudo-publicacao-servico";
export * from "./conteudo-fato-servico";
export * from "./midia-tutor-servico";
export * from "./midia-carga-local";
export { textoWebVtt, WebVttInvalido } from "./webvtt";
export * from "./contexto";
export * from "./empresas";
export * from "./duracoes-videos-demonstracao";
export * from "./midias-publicas-demonstracao";
export * from "./erros";
export * from "./eventos";
export * from "./assinaturas";
export * from "./eventos-ao-vivo";
export * from "./explicacao-privacidade";
export * from "./falhas-consumo-eventos-mock";
export * from "./falhas-indexacao-tutor-mock";
export * from "./historico-individual-demonstracao";
export * from "./ids";
export * from "./identidade";
export * from "./integracoes";
export * from "./mascaramento-privacidade";
export * from "./paginacao";
export * from "./metricas";
export * from "./midia";
export * from "./prazos-privacidade";
export * from "./privacidade";
export * from "./privacidade-servico";
export * from "./progresso";
export * from "./progresso-servico";
export * from "./qualidade-tutor";
export * from "./recomendacao";
export * from "./recomendacao-cargos-servico";
export * from "./recomendacao-decisao";
export * from "./recomendacao-fontes";
export * from "./rota";

export const contrato = {
  configuracao: configuracaoContrato,
  configuracaoServico: configuracaoServicoContrato,
  identidade: identidadeContrato,
  integracoes: integracoesContrato,
  empresas: empresasContrato,
  metricas: metricasContrato,
  privacidade: privacidadeContrato,
  privacidadeServico: privacidadeServicoContrato,
  midia: midiaContrato,
  conteudo: conteudoContrato,
  conteudoGestao: conteudoGestaoContrato,
  conteudoVersoes: conteudoVersoesContrato,
  conteudoPublicacaoServico: conteudoPublicacaoServicoContrato,
  conteudoFatoServico: conteudoFatoServicoContrato,
  midiaTutorServico: midiaTutorServicoContrato,
  progresso: progressoContrato,
  progressoServico: progressoServicoContrato,
  recomendacao: recomendacaoContrato,
  bemEstar: bemEstarContrato,
  notificacoes: notificacoesContrato,
  eventosAoVivo: eventosAoVivoContrato,
  tutor: tutorContrato,
  qualidadeTutor: qualidadeTutorContrato,
};

export type Contrato = typeof contrato;

export const recursosComAuditoriaNaBorda: ReadonlyMap<object, string> = new Map(
  (
    [
      "conteudo",
      "conteudoGestao",
      "conteudoVersoes",
      "eventosAoVivo",
      "metricas",
      "midia",
      "qualidadeTutor",
    ] as const
  ).flatMap((grupo) =>
    Object.entries(contrato[grupo]).map(
      ([nome, rota]) => [rota, `${grupo}.${nome}`] as const,
    ),
  ),
);

/** O cliente público é inferido do contrato completo. */
export interface ClienteContrato extends ContractRouterClient<Contrato> {}
