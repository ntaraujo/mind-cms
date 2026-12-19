import { contrato } from "@mind/contrato";

import { criarMockConfiguracao } from "./configuracao";
import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMockEmpresas } from "./empresas";

export const criarMock = (resolver: ResolvedorContextos) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    configuracao: criarMockConfiguracao(definidores),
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
