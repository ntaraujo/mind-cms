import type { SituacaoAula } from "@mind/contrato";
import { Effect } from "effect";
import { setup, transition } from "xstate";

type EventoMatricula = { type: "MATRICULAR" } | { type: "CONCLUIR" };

const matricula = setup<Record<never, never>, EventoMatricula>(
  {},
).createMachine({
  initial: "nao_matriculada",
  states: {
    nao_matriculada: { on: { MATRICULAR: "ativa" } },
    ativa: { on: { CONCLUIR: "concluida" } },
    concluida: { type: "final" },
  },
});

type EventoAula =
  | { type: "AVANCAR"; fracao: number; limite: number }
  | { type: "INICIAR" }
  | { type: "CONCLUIR" };

const aula = setup<
  Record<never, never>,
  EventoAula,
  {},
  {},
  {},
  { atingiuLimite: undefined }
>({
  guards: {
    atingiuLimite: ({ event }) =>
      event.type === "AVANCAR" && event.fracao >= event.limite,
  },
}).createMachine({
  initial: "nao_iniciada",
  states: {
    nao_iniciada: {
      on: {
        INICIAR: "em_andamento",
        AVANCAR: [
          { target: "concluida", guard: "atingiuLimite" },
          { target: "em_andamento" },
        ],
        CONCLUIR: "concluida",
      },
    },
    em_andamento: {
      on: {
        AVANCAR: { target: "concluida", guard: "atingiuLimite" },
        CONCLUIR: "concluida",
      },
    },
    concluida: { type: "final" },
  },
});

export const transitarMatricula = (
  situacao: "nao_matriculada" | "ativa" | "concluida",
  evento: EventoMatricula,
) =>
  Effect.sync(() => {
    const [estado] = transition(
      matricula,
      matricula.resolveState({ value: situacao, context: {} }),
      evento,
    );
    return estado.value;
  });

export const transitarAula = (situacao: SituacaoAula, evento: EventoAula) =>
  Effect.sync(() => {
    const [estado] = transition(
      aula,
      aula.resolveState({ value: situacao, context: {} }),
      evento,
    );
    return estado.value;
  });
