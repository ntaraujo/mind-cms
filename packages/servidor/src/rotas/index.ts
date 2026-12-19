import { contrato } from "@mind/contrato";
import type { Effect } from "effect";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { BancoComContexto } from "../banco/servico";

import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  executar: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  removerTitular: Parameters<typeof criarRotasPrivacidade>[3],
  abrirBanco: Effect.Effect<BancoComContexto>,
) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
    privacidade: criarRotasPrivacidade(
      resolver,
      executar,
      prazos,
      removerTitular,
    ),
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
