import { contrato } from "@mind/contrato";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { criarRotasEmpresas } from "../../modulos/empresas/rotas";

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
    empresas: criarRotasEmpresas(autenticada, aoVivo.banco),
  };
};
