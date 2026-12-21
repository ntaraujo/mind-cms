import type { EmpresaId } from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import {
  calcularDashboard,
  type PeriodoJornada,
  type VisibilidadeDashboard,
} from "./dashboard";
import { metricasDashboardCache } from "./schema";
import type { TransacaoMetricas } from "./transacao";

// Leitura e projeção serializam apenas por empresa na mesma transação.
// O bloqueio até o commit impede que uma leitura repovoe o cache
// com resultados anteriores à projeção concorrente.
export const serializarDashboard = (
  tx: TransacaoMetricas,
  empresaId: EmpresaId,
) =>
  Effect.gen(function* () {
    yield* tx.execute(sql`select set_config('lock_timeout', '5000', true)`);
    yield* tx.execute(sql`
      select pg_advisory_xact_lock(hashtextextended('mind.metricas.dashboard:' || ${empresaId}, 0))
    `);
  });

export const apagarDashboard = (tx: TransacaoMetricas, empresaId: EmpresaId) =>
  tx
    .delete(metricasDashboardCache)
    .where(eq(metricasDashboardCache.empresaId, empresaId));

const VERSAO_DO_DASHBOARD = 2;

export const lerDashboard = (
  tx: TransacaoMetricas,
  empresaId: EmpresaId,
  filtro: PeriodoJornada,
  visibilidade: VisibilidadeDashboard,
) =>
  Effect.gen(function* () {
    yield* serializarDashboard(tx, empresaId);
    // A versão muda quando o formato do dashboard muda, para o cache antigo
    // não voltar sem os campos novos.
    const chave = JSON.stringify([
      VERSAO_DO_DASHBOARD,
      filtro.inicio,
      filtro.fim,
      filtro.jornadaId,
      visibilidade,
    ]);
    const [entrada] = yield* tx
      .select({ resultado: metricasDashboardCache.resultado })
      .from(metricasDashboardCache)
      .where(
        and(
          eq(metricasDashboardCache.empresaId, empresaId),
          eq(metricasDashboardCache.filtro, chave),
        ),
      );
    if (entrada !== undefined) {
      return entrada.resultado;
    }
    const resultado = yield* calcularDashboard(
      tx,
      empresaId,
      filtro,
      visibilidade,
    );
    yield* tx
      .insert(metricasDashboardCache)
      .values({ empresaId, filtro: chave, resultado });
    return resultado;
  });
