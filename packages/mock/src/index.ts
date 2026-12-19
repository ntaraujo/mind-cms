import { contrato } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMockPrivacidade } from "./privacidade";

export const criarMock = (resolver: ResolvedorContextos) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
    privacidade: criarMockPrivacidade(resolver),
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
