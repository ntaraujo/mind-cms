import type { ContractRouterClient } from "@orpc/contract";
import { eventosAoVivoContrato } from "./eventos-ao-vivo";
import { bemEstarContrato } from "./bem-estar";
import { notificacoesContrato } from "./notificacoes";
import { recomendacaoContrato } from "./recomendacao";
import { conteudoContrato } from "./conteudo";
import {
  conteudoGestaoContrato,
  conteudoVersoesContrato,
} from "./conteudo-gestao";
import { identidadeContrato } from "./identidade";
import { tutorContrato } from "./tutor";
import { privacidadeContrato } from "./privacidade";
import { empresasContrato } from "./empresas";
import { midiaContrato } from "./midia";

import { metricasContrato } from "./metricas";

import { progressoContrato } from "./progresso";

export * from "./agendamento";
export * from "./bem-estar";
export * from "./notificacoes";
export * from "./configuracao";
export * from "./recomendacao";
export * from "./conteudo";
export * from "./conteudo-gestao";
export * from "./eventos-ao-vivo";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";

export * from "./progresso";
export * from "./midia";
export * from "./rota";
export * from "./tutor";
export * from "./tutor-modelos";
export * from "./empresas";
export * from "./privacidade";
export * from "./mascaramento-privacidade";
export * from "./prazos-privacidade";
export * from "./explicacao-privacidade";

export const contrato = {
  identidade: identidadeContrato,
  recomendacao: recomendacaoContrato,
  conteudo: conteudoContrato,
  conteudoGestao: conteudoGestaoContrato,
  conteudoVersoes: conteudoVersoesContrato,

  metricas: metricasContrato,

  progresso: progressoContrato,

  privacidade: privacidadeContrato,
  empresas: empresasContrato,
  tutor: tutorContrato,
  eventosAoVivo: eventosAoVivoContrato,
  bemEstar: bemEstarContrato,
  notificacoes: notificacoesContrato,
  midia: midiaContrato,
};

export type Contrato = typeof contrato;

/** Rotas do contrato canônico disponíveis no protótipo do aluno. */
export type ClienteContrato = ContractRouterClient<
  Pick<
    Contrato,
    | "conteudo"
    | "empresas"
    | "metricas"
    | "midia"
    | "privacidade"
    | "recomendacao"
    | "tutor"
    | "bemEstar"
    | "notificacoes"
  > & {
    identidade: Pick<
      Contrato["identidade"],
      "entrar" | "sair" | "sessaoAtual" | "perfil" | "pedirRedefinicaoSenha"
    >;
    eventosAoVivo: Pick<
      Contrato["eventosAoVivo"],
      | "agenda"
      | "detalhe"
      | "inscrever"
      | "ingresso"
      | "qrSala"
      | "registrarPresencaQr"
      | "abrirLink"
    >;
    progresso: Omit<Contrato["progresso"], "lerCertificados">;
  }
>;
