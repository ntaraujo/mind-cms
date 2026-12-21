import type {
  AulaId,
  CursoId,
  SituacaoAula,
  TrechoAssistido,
} from "@mind/contrato";
import { Effect } from "effect";

import { consolidarTrechos, segundosAssistidos } from "./dominio";
import { transitarAula, transitarMatricula } from "./maquinas";

export const decidirAvancoVideo = (
  anterior: {
    readonly situacao: SituacaoAula;
    readonly trechos: readonly TrechoAssistido[];
    readonly posicaoSegundos: number;
  },
  entrada: {
    readonly trechos: readonly TrechoAssistido[];
    readonly posicaoSegundos: number;
    readonly duracaoSegundos: number | null;
    readonly limite: number;
  },
) =>
  Effect.gen(function* () {
    if (entrada.duracaoSegundos === null) {
      const situacao = yield* transitarAula(anterior.situacao, {
        type: "INICIAR",
      });
      return {
        situacao,
        trechos: anterior.trechos,
        posicaoSegundos: anterior.posicaoSegundos,
        fracaoAssistida: 0,
        iniciou: anterior.situacao === "nao_iniciada",
        concluiu: false,
      };
    }
    const trechos = consolidarTrechos(
      anterior.trechos,
      entrada.trechos,
      entrada.duracaoSegundos,
    );
    const fracaoAssistida =
      segundosAssistidos(trechos) / entrada.duracaoSegundos;
    const situacao = yield* transitarAula(anterior.situacao, {
      type: "AVANCAR",
      fracao: fracaoAssistida,
      limite: entrada.limite,
    });
    return {
      situacao,
      trechos,
      posicaoSegundos: Math.min(
        entrada.posicaoSegundos,
        entrada.duracaoSegundos,
      ),
      fracaoAssistida,
      iniciou: anterior.situacao === "nao_iniciada",
      concluiu: anterior.situacao !== "concluida" && situacao === "concluida",
    };
  });

export const decidirConclusaoAula = (situacaoAnterior: SituacaoAula) =>
  Effect.gen(function* () {
    const situacao = yield* transitarAula(situacaoAnterior, {
      type: "CONCLUIR",
    });
    return {
      situacao,
      iniciou: situacaoAnterior === "nao_iniciada",
      concluiu: situacaoAnterior !== "concluida" && situacao === "concluida",
    };
  });

export const decidirConclusaoCurso = (
  situacao: "ativa" | "concluida",
  aulasPublicadas: readonly AulaId[],
  aulasConcluidas: readonly AulaId[],
) =>
  Effect.gen(function* () {
    if (
      situacao === "concluida" ||
      aulasPublicadas.length === 0 ||
      !aulasPublicadas.every((aula) => aulasConcluidas.includes(aula))
    ) {
      return { situacao, concluiu: false };
    }
    const proxima = yield* transitarMatricula(situacao, { type: "CONCLUIR" });
    return { situacao: proxima, concluiu: proxima === "concluida" };
  });

export const decidirConclusaoJornada = (
  cursosPublicados: readonly CursoId[],
  cursosConcluidos: readonly CursoId[],
  jornadaConcluida: boolean,
) =>
  !jornadaConcluida &&
  cursosPublicados.length > 0 &&
  cursosPublicados.every((curso) => cursosConcluidos.includes(curso));
