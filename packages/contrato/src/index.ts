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
  conteudo: conteudoContrato,
  conteudoGestao: conteudoGestaoContrato,
  conteudoVersoes: conteudoVersoesContrato,

  metricas: metricasContrato,

  progresso: progressoContrato,

  privacidade: privacidadeContrato,
  empresas: empresasContrato,
  tutor: tutorContrato,
  midia: midiaContrato,
};

export type Contrato = typeof contrato;
