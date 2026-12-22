import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const filtroDashboardSchema = z.strictObject({
  inicio: z.iso.datetime(),
  fim: z.iso.datetime(),
  jornadaId: jornadaIdSchema.nullable(),
  empresaId: empresaIdSchema.nullable(),
});
export type FiltroDashboard = z.infer<typeof filtroDashboardSchema>;

export const aulaAbandonoSchema = z.strictObject({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  iniciaram: z.int().nonnegative(),
  abandonaram: z.int().nonnegative(),
  taxaAbandono: z.number().min(0).max(1),
});
export type AulaAbandono = z.infer<typeof aulaAbandonoSchema>;

export const eventoPresencaSchema = z.strictObject({
  eventoId: eventoAoVivoIdSchema,
  inscritos: z.int().nonnegative(),
  presentes: z.int().nonnegative(),
});
export type EventoPresenca = z.infer<typeof eventoPresencaSchema>;

export const minimoPessoasNoDashboardDaEmpresa = 5;

export const pontoSerieSchema = z.strictObject({
  /** Começo do trecho: uma segunda-feira, 00:00 UTC. */
  inicio: z.iso.datetime(),
  /** Fim do trecho, exclusivo: a segunda-feira seguinte. */
  fim: z.iso.datetime(),
  valor: z.int().nonnegative(),
});
export type PontoSerie = z.infer<typeof pontoSerieSchema>;

/**
 * Um número ao longo do período, em trechos de uma semana. Para a empresa,
 * todo trecho com alguém tem ao menos o mínimo de pessoas: uma semana com de
 * 1 a 4 pessoas se junta às seguintes até o grupo chegar ao mínimo. Nenhum
 * trecho fica oculto, então a soma dos trechos é o total e nada se descobre
 * por subtração. Os trechos são montados sobre toda a história da empresa
 * (na jornada do filtro) e o período só escolhe quais aparecem, então dois
 * períodos diferentes mostram os mesmos trechos e um não se tira do outro.
 * Sem trecho com gente, a série não vem.
 */
export const serieSchema = z.array(pontoSerieSchema).readonly().nullable();
export type Serie = z.infer<typeof serieSchema>;

export const dashboardSchema = z.strictObject({
  matriculas: z.int().nonnegative().nullable(),
  taxaConclusao: z.number().min(0).max(1).nullable(),
  /** Matrículas criadas em cada semana ou mês. */
  serieMatriculas: serieSchema,
  /** Pessoas que concluíram ao menos um curso em cada semana ou mês. */
  serieConclusoes: serieSchema,
  aulasMaisAbandono: z.array(aulaAbandonoSchema).readonly(),
  eventos: z.array(eventoPresencaSchema).readonly(),
});
export type Dashboard = z.infer<typeof dashboardSchema>;

export const metricasContrato = {
  dashboard: rotaAutenticada(
    {
      recurso: "metricas.dashboard",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) => base.input(filtroDashboardSchema).output(dashboardSchema),
  ),
};

/** Um registro que entra numa série: quando aconteceu e de quem é. */
export interface RegistroSerie {
  readonly data: string;
  readonly alunoId: string;
}

const UMA_SEMANA = 7 * 86_400_000;

/** Segunda-feira, 00:00 UTC, da semana do instante. */
const inicioDaSemana = (instante: number): number => {
  const data = new Date(instante);
  const dia = Date.UTC(
    data.getUTCFullYear(),
    data.getUTCMonth(),
    data.getUTCDate(),
  );
  // getUTCDay: domingo é 0; a semana começa na segunda.
  return dia - ((data.getUTCDay() + 6) % 7) * 86_400_000;
};

interface Trecho {
  inicio: number;
  fim: number;
  registros: number;
  pessoas: Set<string>;
}

/**
 * Monta a série de um período, a mesma regra no servidor e no mock.
 * `registros` são todos até o fim do período, não só os do período.
 * `valor` conta registros (matrículas) ou pessoas distintas (conclusões).
 */
export const montarSerie = ({
  inicio,
  fim,
  registros,
  contar,
  restrito,
}: {
  inicio: string;
  fim: string;
  registros: readonly RegistroSerie[];
  contar: "registros" | "pessoas";
  restrito: boolean;
}): Serie => {
  const comeco = Date.parse(inicio);
  const termino = Date.parse(fim);
  const doPeriodo = registros
    .map((registro) => ({
      semana: inicioDaSemana(Date.parse(registro.data)),
      instante: Date.parse(registro.data),
      alunoId: registro.alunoId,
    }))
    .filter(({ instante }) => instante <= termino);
  const primeiraSemana = inicioDaSemana(
    doPeriodo.reduce(
      (menor, { instante }) => Math.min(menor, instante),
      comeco,
    ),
  );
  // Cada semana conta os registros que caem nela: a série começa na semana
  // do registro mais antigo, então todo registro tem a sua semana.
  const semanas: Trecho[] = [];
  for (let semana = primeiraSemana; semana <= termino; semana += UMA_SEMANA) {
    const daSemana = doPeriodo.filter((registro) => registro.semana === semana);
    semanas.push({
      inicio: semana,
      fim: semana + UMA_SEMANA,
      registros: daSemana.length,
      pessoas: new Set(daSemana.map(({ alunoId }) => alunoId)),
    });
  }

  const juntar = (a: Trecho, b: Trecho): Trecho => ({
    inicio: a.inicio,
    fim: b.fim,
    registros: a.registros + b.registros,
    pessoas: new Set([...a.pessoas, ...b.pessoas]),
  });
  const pequeno = (trecho: Trecho) =>
    restrito &&
    trecho.pessoas.size > 0 &&
    trecho.pessoas.size < minimoPessoasNoDashboardDaEmpresa;

  const trechos: Trecho[] = [];
  let aberto: Trecho | null = null;
  for (const semana of semanas) {
    if (aberto === null) {
      if (pequeno(semana)) aberto = semana;
      else trechos.push(semana);
      continue;
    }
    aberto = juntar(aberto, semana);
    if (!pequeno(aberto)) {
      trechos.push(aberto);
      aberto = null;
    }
  }
  // Sobrou um grupo pequeno no fim: junta com os trechos anteriores até o
  // último que tinha gente.
  while (aberto !== null) {
    const anterior = trechos.pop();
    if (anterior === undefined) return null;
    aberto = juntar(anterior, aberto);
    if (!pequeno(aberto)) {
      trechos.push(aberto);
      aberto = null;
    }
  }

  const noPeriodo = trechos.filter(
    (trecho) => trecho.fim > comeco && trecho.inicio <= termino,
  );
  if (!noPeriodo.some((trecho) => trecho.pessoas.size > 0)) return null;
  return noPeriodo.map((trecho) => ({
    inicio: new Date(trecho.inicio).toISOString(),
    fim: new Date(trecho.fim).toISOString(),
    valor: contar === "registros" ? trecho.registros : trecho.pessoas.size,
  }));
};
