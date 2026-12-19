import { contrato } from "@mind/contrato";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { Effect } from "effect";

import { criarRotasEmpresas } from "../../modulos/empresas/rotas";

import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  aoVivo: DependenciasAoVivo,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  const executar: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      aoVivo.banco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  return {
    eventosAoVivo: criarRotasAoVivo(definidores, aoVivo),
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
    empresas: criarRotasEmpresas(autenticada, aoVivo.banco),
  };
};
