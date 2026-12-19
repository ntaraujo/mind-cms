import { contrato } from "@mind/contrato";

import {
  criarEstadoProgressoMock,
  criarRotasProgressoMock,
  type IntegracaoProgressoMock,
} from "./progresso";
import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";

export const criarMock = (resolver: ResolvedorContextos) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
    identidade: {
      sessaoAtual: autenticada(contrato.identidade.sessaoAtual).handler(
        ({ context }) => ({
          usuarioId: context.usuarioId,
          empresaId: context.empresaId,
          papeis: context.papeis,
        }),
      ),
    },
  };
};

export const criarMockComProgresso = (
  resolver: ResolvedorContextos,
  integracao: IntegracaoProgressoMock,
) => ({
  ...criarMock(resolver),
  progresso: criarRotasProgressoMock(
    criarDefinidores(resolver),
    criarEstadoProgressoMock(integracao),
  ),
});
