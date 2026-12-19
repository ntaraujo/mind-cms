import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  abrirBanco: Effect.Effect<BancoComContexto>,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  const executar: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  return {
    configuracao: criarRotasConfiguracao(definidores, abrirBanco),
    metricas: { dashboard: criarRotaDashboard(autenticada, executar) },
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
