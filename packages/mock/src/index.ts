import { contrato, type RemoverTitularCliente } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMockEmpresas } from "./empresas";
import { criarMockPrivacidade } from "./privacidade";

const removerTitularNaoIntegrado: RemoverTitularCliente = () =>
  Promise.reject(
    new Error(
      "O contrato de remoção de Identidade ainda não está integrado neste mock",
    ),
  );

export const criarMock = (resolver: ResolvedorContextos) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
    empresas: criarMockEmpresas(autenticada),
    privacidade: criarMockPrivacidade(resolver, removerTitularNaoIntegrado),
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
