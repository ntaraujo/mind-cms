import { criarMockEmpresas } from "./empresas";
import { contrato } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMidiaMock, type AutorizarCatalogoMock } from "./midia";

export const criarMock = (
  resolver: ResolvedorContextos,
  autorizarCatalogo?: AutorizarCatalogoMock,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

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
    empresas: criarMockEmpresas(autenticada),
    midia: criarMidiaMock(definidores, autorizarCatalogo),
  };
};
