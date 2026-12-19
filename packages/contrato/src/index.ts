import { conteudoContrato } from "./conteudo";
import {
  conteudoGestaoContrato,
  conteudoVersoesContrato,
} from "./conteudo-gestao";
import { identidadeContrato } from "./identidade";
import { empresasContrato } from "./empresas";

export * from "./conteudo";
export * from "./conteudo-gestao";
export * from "./eventos-ao-vivo";
export * from "./contexto";
export * from "./erros";
export * from "./eventos";
export * from "./ids";
export * from "./identidade";
export * from "./rota";
export * from "./empresas";

export const contrato = {
  identidade: identidadeContrato,
  conteudo: conteudoContrato,
  conteudoGestao: conteudoGestaoContrato,
  conteudoVersoes: conteudoVersoesContrato,
  empresas: empresasContrato,
};

export type Contrato = typeof contrato;
