import { conteudoContrato } from "./conteudo";
import {
  conteudoGestaoContrato,
  conteudoVersoesContrato,
} from "./conteudo-gestao";
import { identidadeContrato } from "./identidade";
import { metricasContrato } from "./metricas";

export * from "./auditoria";
export * from "./conteudo";
export * from "./conteudo-gestao";
export * from "./eventos-ao-vivo";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./metricas";
export * from "./rota";

export const contrato = {
  identidade: identidadeContrato,
  conteudo: conteudoContrato,
  conteudoGestao: conteudoGestaoContrato,
  conteudoVersoes: conteudoVersoesContrato,

  metricas: metricasContrato,
};

export type Contrato = typeof contrato;
