import { contrato } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMidiaMock } from "./midia";

export const criarMock = (resolver: ResolvedorContextos) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    midia: criarMidiaMock(definidores),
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
