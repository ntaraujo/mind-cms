import { contrato } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMockAoVivo } from "./eventos-ao-vivo";
import { criarMockEmpresas } from "./empresas";

export const criarMock = (resolver: ResolvedorContextos) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    eventosAoVivo: criarMockAoVivo(definidores),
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
