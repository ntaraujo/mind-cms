import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  midia: DependenciasMidia,
) => {
  const { autenticada } = criarDefinidores(resolver);

  const executar: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      midia.abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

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
    empresas: criarRotasEmpresas(autenticada, midia.abrirBanco),
    midia: criarRotasMidia(autenticada, midia),
  };
};
