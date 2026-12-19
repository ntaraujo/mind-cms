import { contrato } from "@mind/contrato";
import type { Effect } from "effect";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { BancoComContexto } from "../banco/servico";

import { criarRotasTutor } from "../../modulos/tutor/rotas";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  abrirBanco: Effect.Effect<BancoComContexto>,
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
    empresas: criarRotasEmpresas(autenticada, abrirBanco),
  };
};

/**
 * A ligação do Tutor só existe na composição que oferece privacidade, pacote
 * e retenção pelas fronteiras reais. A base isolada não simula esses serviços.
 */
export const criarRouterComTutor = (
  resolver: ResolvedorContextos,
  env: Parameters<typeof criarRotasTutor>[1],
  fronteiras: Parameters<typeof criarRotasTutor>[2],
  abrirBanco: Effect.Effect<BancoComContexto>,
) => ({
  ...criarRouter(resolver, abrirBanco),
  tutor: criarRotasTutor(criarDefinidores(resolver), env, fronteiras),
});
