import { contrato } from "@mind/contrato";

import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  executar: BancoComContexto["executar"],
) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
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
  };
};
