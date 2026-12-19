import { contrato } from "@mind/contrato";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  aoVivo: DependenciasAoVivo,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    eventosAoVivo: criarRotasAoVivo(definidores, aoVivo),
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
