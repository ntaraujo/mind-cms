import { contrato } from "@mind/contrato";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";
import type { criarServicoBanco } from "../banco/servico";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    configuracao: criarRotasConfiguracao(definidores, abrirBanco),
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
