import { contrato } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMockConteudo } from "./conteudo";
import { criarMockEmpresas } from "./empresas";

export const criarMock = (resolver: ResolvedorContextos) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
    ...criarMockConteudo(autenticada),
    identidade: {
      sessaoAtual: autenticada(contrato.identidade.sessaoAtual).handler(
        ({ context }) => ({
          usuarioId: context.usuarioId,
          empresaId: context.empresaId,
          papeis: context.papeis,
        }),
      ),
    },
    empresas: criarMockEmpresas(autenticada),
  };
};
