import { contrato } from "@mind/contrato";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  midia: DependenciasMidia,
) => {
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
    midia: criarRotasMidia(autenticada, midia),
  };
};
