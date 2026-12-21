import type { ContextoAutenticado, CursoId } from "@mind/contrato";
import { Data, Effect } from "effect";

import { FronteirasTutor } from "./fluxo";
import { FalhaModeloTutor, ModelosTutor } from "./modelos";
import { ArmazenamentoTutor } from "./portas";

export class IndiceCursosIndisponivel extends Data.TaggedError(
  "IndiceCursosIndisponivel",
)<{}> {}

export class PrazoBuscaCursos extends Data.TaggedError(
  "PrazoBuscaCursos",
)<{}> {}

export const buscarCursosTutor = (
  contexto: ContextoAutenticado,
  consulta: string,
) =>
  Effect.gen(function* () {
    const fronteiras = yield* FronteirasTutor;
    const modelos = yield* ModelosTutor;
    const armazenamento = yield* ArmazenamentoTutor;
    const autorizacao = yield* fronteiras.fontesAutorizadas(contexto);
    const aulasAutorizadas = Object.keys(autorizacao.versoesAulaPorId).length;
    if (aulasAutorizadas === 0) {
      return {
        cursoIds: [],
        cobertura: { aulasAutorizadas, aulasComTrechosVisiveis: 0 },
      };
    }
    const mascarada = yield* fronteiras.mascarar(contexto, consulta);
    const [vetor] = yield* modelos.embeddings([mascarada.texto]);
    if (vetor === undefined) {
      return yield* Effect.fail(
        new FalhaModeloTutor({
          operacao: "embedding",
          causa: new Error("O modelo não retornou o vetor da consulta"),
        }),
      );
    }
    const trechos = yield* armazenamento.buscarCursosPorVetor(
      contexto,
      autorizacao,
      vetor,
    );
    if (trechos.length === 0) {
      return yield* Effect.fail(new IndiceCursosIndisponivel());
    }
    const cursos = new Set<CursoId>();
    const aulas = new Set<string>();
    for (const trecho of trechos) {
      if (trecho.cursoId === null) {
        return yield* Effect.fail(new IndiceCursosIndisponivel());
      }
      cursos.add(trecho.cursoId);
      aulas.add(trecho.aulaId);
    }
    return {
      cursoIds: [...cursos],
      cobertura: { aulasAutorizadas, aulasComTrechosVisiveis: aulas.size },
    };
  }).pipe(
    Effect.timeoutOrElse({
      duration: "100 seconds",
      orElse: () => Effect.fail(new PrazoBuscaCursos()),
    }),
  );
