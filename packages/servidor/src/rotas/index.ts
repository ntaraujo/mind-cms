import { contrato } from "@mind/contrato";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";

import {
  criarRotasConteudo,
  type DependenciasConteudo,
} from "../../modulos/conteudo/rotas";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  conteudo: DependenciasConteudo,
) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
    ...criarRotasConteudo(autenticada, conteudo),
    identidade: {
      sessaoAtual: autenticada(contrato.identidade.sessaoAtual).handler(
        ({ context }) => ({
          usuarioId: context.usuarioId,
          empresaId: context.empresaId,
          papeis: context.papeis,
        }),
      ),
    },
    empresas: criarRotasEmpresas(autenticada, conteudo.abrirBanco),
  };
};
