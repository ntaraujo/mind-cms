import type { SituacaoAula, TrechoAssistido } from "@mind/contrato";
import { setup, transition } from "xstate";

export type SituacaoMatricula = "nao_matriculada" | "ativa" | "concluida";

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
  { type: "AVANCAR"; fracao: number; limite: number } | { type: "CONCLUIR" };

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
  valor: SituacaoMatricula,
  evento: EventoMatricula,
): SituacaoMatricula => {
  const [estado] = transition(
    matricula,
    matricula.resolveState({ value: valor, context: {} }),
    evento,
  );
  return estado.value;
};

export const transitarAula = (
  valor: SituacaoAula,
  evento: EventoAula,
): SituacaoAula => {
  const [estado] = transition(
    aula,
    aula.resolveState({ value: valor, context: {} }),
    evento,
  );
  return estado.value;
};

export const consolidarTrechos = (
  anteriores: readonly TrechoAssistido[],
  novos: readonly TrechoAssistido[],
  duracao: number,
): readonly TrechoAssistido[] => {
  const ordenados = [...anteriores, ...novos]
    .map(({ inicioSegundos, fimSegundos }) => ({
      inicioSegundos: Math.min(inicioSegundos, duracao),
      fimSegundos: Math.min(fimSegundos, duracao),
    }))
    .filter(({ inicioSegundos, fimSegundos }) => fimSegundos > inicioSegundos)
    .sort((a, b) => a.inicioSegundos - b.inicioSegundos);
  const unidos: TrechoAssistido[] = [];
  for (const trecho of ordenados) {
    const anterior = unidos.at(-1);
    if (
      anterior !== undefined &&
      trecho.inicioSegundos <= anterior.fimSegundos
    ) {
      anterior.fimSegundos = Math.max(anterior.fimSegundos, trecho.fimSegundos);
    } else {
      unidos.push(trecho);
    }
  }
  return unidos;
};

export const segundosAssistidos = (trechos: readonly TrechoAssistido[]) =>
  trechos.reduce(
    (segundos, trecho) => segundos + trecho.fimSegundos - trecho.inicioSegundos,
    0,
  );
