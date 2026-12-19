import { contrato } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarRotasTutorMock, type FronteirasTutorMock } from "./tutor";
import { criarMockEmpresas } from "./empresas";

export type { FronteirasTutorMock } from "./tutor";

export const criarMock = (
  resolver: ResolvedorContextos,
  tutor: FronteirasTutorMock,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    tutor: criarRotasTutorMock(definidores, tutor),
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
