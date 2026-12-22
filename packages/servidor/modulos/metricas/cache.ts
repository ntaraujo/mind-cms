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

const UMA_HORA = 3_600_000;

/**
 * O painel pede o período até "agora", com milissegundos. Levado ao fim da
 * hora, o mesmo recorte vira a mesma chave durante a hora inteira e o cache
 * acerta. Os fatos só existem até o instante da leitura, então o fim
 * arredondado para cima não traz nenhum número a mais; o que chegar depois,
 * dentro da hora, apaga o cache pela projeção.
 */
const fimDaHora = (fim: string) =>
  new Date(Math.ceil(Date.parse(fim) / UMA_HORA) * UMA_HORA).toISOString();

export const lerDashboard = (
  tx: TransacaoMetricas,
  empresaId: EmpresaId,
  pedido: PeriodoJornada,
  visibilidade: VisibilidadeDashboard,
) =>
  Effect.gen(function* () {
    yield* serializarDashboard(tx, empresaId);
    // A chave e o cálculo usam o mesmo fim, para o resultado guardado ser
    // exatamente o da chave.
    const filtro: PeriodoJornada = {
      inicio: pedido.inicio,
      fim: fimDaHora(pedido.fim),
      jornadaId: pedido.jornadaId,
    };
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
