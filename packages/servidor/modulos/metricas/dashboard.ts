import {
  minimoPessoasNoDashboardDaEmpresa,
  montarSerie,
  type Dashboard,
  type EmpresaId,
  type FiltroDashboard,
} from "@mind/contrato";
import {
  and,
  between,
  count,
  countDistinct,
  desc,
  eq,
  exists,
  gt,
  gte,
  lte,
  notExists,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Effect } from "effect";
import {
  metricasConclusoesAula,
  metricasConclusoesCurso,
  metricasIniciosAula,
  metricasInscricoes,
  metricasMatriculas,
  metricasPresencas,
} from "./schema";
import type { TransacaoMetricas } from "./transacao";

export type VisibilidadeDashboard = "empresa" | "plataforma";

export type PeriodoJornada = Pick<
  FiltroDashboard,
  "inicio" | "fim" | "jornadaId"
>;

const janela = (
  data: SQLWrapper,
  jornada: SQLWrapper,
  filtro: PeriodoJornada,
) =>
  and(
    between(
      data,
      sql`${filtro.inicio}::timestamptz`,
      sql`${filtro.fim}::timestamptz`,
    ),
    filtro.jornadaId === null ? undefined : eq(jornada, filtro.jornadaId),
  );

export const calcularDashboard = (
  tx: TransacaoMetricas,
  empresaId: EmpresaId,
  filtro: PeriodoJornada,
  visibilidade: VisibilidadeDashboard,
) =>
  Effect.gen(function* () {
    const concluiuCurso = tx
      .select({ id: metricasConclusoesCurso.id })
      .from(metricasConclusoesCurso)
      .where(
        and(
          eq(metricasConclusoesCurso.empresaId, metricasMatriculas.empresaId),
          eq(metricasConclusoesCurso.alunoId, metricasMatriculas.alunoId),
          janela(
            metricasConclusoesCurso.concluidoEm,
            metricasConclusoesCurso.jornadaId,
            filtro,
          ),
        ),
      );
    const matriculados = countDistinct(metricasMatriculas.alunoId);
    const restrito = visibilidade === "empresa";
    const ocultarMatriculas = and(
      sql`${restrito}`,
      sql`${matriculados} < ${minimoPessoasNoDashboardDaEmpresa}`,
    );
    const indicadores = yield* Effect.head(
      tx
        .select({
          matriculas: sql`
            case when ${ocultarMatriculas} then null else count(*) end
          `.mapWith((valor) => (valor === null ? null : Number(valor))),
          taxaConclusao: sql`
            case when ${ocultarMatriculas} then null else
              (count(distinct ${metricasMatriculas.alunoId}) filter (where ${exists(concluiuCurso)}))
              ::float8 / nullif(${matriculados}, 0)
            end
          `.mapWith((valor) => (valor === null ? null : Number(valor))),
        })
        .from(metricasMatriculas)
        .where(
          and(
            eq(metricasMatriculas.empresaId, empresaId),
            janela(
              metricasMatriculas.criadaEm,
              metricasMatriculas.jornadaId,
              filtro,
            ),
          ),
        ),
    );

    const inicios = tx
      .select({
        alunoId: metricasIniciosAula.alunoId,
        cursoId: metricasIniciosAula.cursoId,
        aulaId: metricasIniciosAula.aulaId,
        ordemAula: sql`max(${metricasIniciosAula.ordemAula})`
          .mapWith(Number)
          .as("ordem_aula"),
      })
      .from(metricasIniciosAula)
      .where(
        and(
          eq(metricasIniciosAula.empresaId, empresaId),
          janela(
            metricasIniciosAula.iniciadaEm,
            metricasIniciosAula.jornadaId,
            filtro,
          ),
        ),
      )
      .groupBy(
        metricasIniciosAula.alunoId,
        metricasIniciosAula.cursoId,
        metricasIniciosAula.aulaId,
      )
      .as("inicios");

    const concluiuAula = tx
      .select({ id: metricasConclusoesAula.id })
      .from(metricasConclusoesAula)
      .where(
        and(
          eq(metricasConclusoesAula.empresaId, empresaId),
          eq(metricasConclusoesAula.alunoId, inicios.alunoId),
          eq(metricasConclusoesAula.cursoId, inicios.cursoId),
          eq(metricasConclusoesAula.aulaId, inicios.aulaId),
        ),
      );
    const inicioPosterior = alias(metricasIniciosAula, "inicio_posterior");
    const iniciouAulaPosterior = tx
      .select({ id: inicioPosterior.id })
      .from(inicioPosterior)
      .where(
        and(
          eq(inicioPosterior.empresaId, empresaId),
          eq(inicioPosterior.alunoId, inicios.alunoId),
          eq(inicioPosterior.cursoId, inicios.cursoId),
          gt(inicioPosterior.ordemAula, inicios.ordemAula),
        ),
      );

    const abandonaram = sql`
      count(*) filter (where ${notExists(concluiuAula)} and ${notExists(iniciouAulaPosterior)})
    `.mapWith(Number);
    const taxaAbandono = sql`${abandonaram}::float8 / count(*)`.mapWith(Number);
    const aulasMaisAbandono = yield* tx
      .select({
        aulaId: inicios.aulaId,
        cursoId: inicios.cursoId,
        iniciaram: count(),
        abandonaram,
        taxaAbandono,
      })
      .from(inicios)
      .groupBy(inicios.aulaId, inicios.cursoId)
      .having(
        restrito ? gte(count(), minimoPessoasNoDashboardDaEmpresa) : undefined,
      )
      .orderBy(
        desc(taxaAbandono),
        desc(count()),
        inicios.aulaId,
        inicios.cursoId,
      );

    const registros = tx
      .select({
        eventoId: metricasInscricoes.eventoId,
        alunoId: metricasInscricoes.alunoId,
        presenca: sql`false`.as("presenca"),
      })
      .from(metricasInscricoes)
      .where(
        and(
          eq(metricasInscricoes.empresaId, empresaId),
          janela(
            metricasInscricoes.confirmadaEm,
            metricasInscricoes.jornadaId,
            filtro,
          ),
        ),
      )
      .unionAll(
        tx
          .select({
            eventoId: metricasPresencas.eventoId,
            alunoId: metricasPresencas.alunoId,
            presenca: sql`true`.as("presenca"),
          })
          .from(metricasPresencas)
          .where(
            and(
              eq(metricasPresencas.empresaId, empresaId),
              janela(
                metricasPresencas.registradaEm,
                metricasPresencas.jornadaId,
                filtro,
              ),
            ),
          ),
      )
      .as("registros_evento");
    const eventos = yield* tx
      .select({
        eventoId: registros.eventoId,
        inscritos:
          sql`count(distinct ${registros.alunoId}) filter (where not ${registros.presenca})`.mapWith(
            Number,
          ),
        presentes:
          sql`count(distinct ${registros.alunoId}) filter (where ${registros.presenca})`.mapWith(
            Number,
          ),
      })
      .from(registros)
      .groupBy(registros.eventoId)
      .having(
        restrito
          ? gte(
              countDistinct(registros.alunoId),
              minimoPessoasNoDashboardDaEmpresa,
            )
          : undefined,
      )
      .orderBy(registros.eventoId);

    // As séries saem dos mesmos fatos dos indicadores; a regra do mínimo de
    // pessoas por ponto é a do contrato, igual no mock.
    const datasMatriculas = yield* tx
      .select({
        data: sql`${metricasMatriculas.criadaEm}`.mapWith((valor) =>
          new Date(String(valor)).toISOString(),
        ),
        alunoId: metricasMatriculas.alunoId,
      })
      .from(metricasMatriculas)
      .where(
        and(
          eq(metricasMatriculas.empresaId, empresaId),
          // Toda a história até o fim do período: os trechos não dependem
          // do começo escolhido.
          lte(metricasMatriculas.criadaEm, sql`${filtro.fim}::timestamptz`),
          filtro.jornadaId === null
            ? undefined
            : eq(metricasMatriculas.jornadaId, filtro.jornadaId),
        ),
      );
    const datasConclusoes = yield* tx
      .select({
        data: sql`${metricasConclusoesCurso.concluidoEm}`.mapWith((valor) =>
          new Date(String(valor)).toISOString(),
        ),
        alunoId: metricasConclusoesCurso.alunoId,
      })
      .from(metricasConclusoesCurso)
      .where(
        and(
          eq(metricasConclusoesCurso.empresaId, empresaId),
          // Toda a história até o fim do período: os trechos não dependem
          // do começo escolhido.
          lte(
            metricasConclusoesCurso.concluidoEm,
            sql`${filtro.fim}::timestamptz`,
          ),
          filtro.jornadaId === null
            ? undefined
            : eq(metricasConclusoesCurso.jornadaId, filtro.jornadaId),
        ),
      );

    return {
      ...indicadores,
      serieMatriculas: montarSerie({
        inicio: filtro.inicio,
        fim: filtro.fim,
        registros: datasMatriculas,
        contar: "registros",
        restrito,
      }),
      serieConclusoes: montarSerie({
        inicio: filtro.inicio,
        fim: filtro.fim,
        registros: datasConclusoes,
        contar: "pessoas",
        restrito,
      }),
      aulasMaisAbandono,
      eventos,
    } satisfies Dashboard;
  });
