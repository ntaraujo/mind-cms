import { contrato } from "@mind/contrato";
import type { Effect } from "effect";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { BancoComContexto } from "../banco/servico";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  abrirBanco: Effect.Effect<BancoComContexto>,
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
    empresas: criarRotasEmpresas(autenticada, abrirBanco),
  };
};
