import { assign, initialTransition, setup, transition } from "xstate";

import type { presencasAoVivo } from "./schema";

type Presenca = typeof presencasAoVivo.$inferSelect;
type Etapa =
  | { tipo: "inserindo" }
  | { tipo: "publicando"; presenca: Presenca }
  | { tipo: "complementando"; duracaoSegundos: number }
  | { tipo: "consultando" }
  | { tipo: "concluida"; presenca: Presenca };
type Evento =
  | { type: "inserida"; presenca: Presenca }
  | { type: "existenteComDuracao"; duracaoSegundos: number }
  | { type: "existente" }
  | { type: "publicada"; presenca: Presenca }
  | { type: "complementada"; presenca: Presenca }
  | { type: "inalterada" }
  | { type: "consultada"; presenca: Presenca };

const tipos = (): { context: { etapa: Etapa }; events: Evento } => ({
  context: { etapa: { tipo: "inserindo" } },
  events: { type: "existente" },
});

const maquinaPresenca = setup({ types: tipos() }).createMachine({
  initial: "inserindo",
  context: { etapa: { tipo: "inserindo" } },
  states: {
    inserindo: {
      on: {
        inserida: {
          target: "publicando",
          actions: assign({
            etapa: ({ event }) => ({
              tipo: "publicando",
              presenca: event.presenca,
            }),
          }),
        },
        existenteComDuracao: {
          target: "complementando",
          actions: assign({
            etapa: ({ event }) => ({
              tipo: "complementando",
              duracaoSegundos: event.duracaoSegundos,
            }),
          }),
        },
        existente: {
          target: "consultando",
          actions: assign({ etapa: { tipo: "consultando" } }),
        },
      },
    },
    publicando: {
      on: {
        publicada: {
          target: "concluida",
          actions: assign({
            etapa: ({ event }) => ({
              tipo: "concluida",
              presenca: event.presenca,
            }),
          }),
        },
      },
    },
    complementando: {
      on: {
        complementada: {
          target: "concluida",
          actions: assign({
            etapa: ({ event }) => ({
              tipo: "concluida",
              presenca: event.presenca,
            }),
          }),
        },
        inalterada: {
          target: "consultando",
          actions: assign({ etapa: { tipo: "consultando" } }),
        },
      },
    },
    consultando: {
      on: {
        consultada: {
          target: "concluida",
          actions: assign({
            etapa: ({ event }) => ({
              tipo: "concluida",
              presenca: event.presenca,
            }),
          }),
        },
      },
    },
    concluida: { type: "final" },
  },
});

export const iniciarPresenca = () => initialTransition(maquinaPresenca)[0];

export const transicionarPresenca = (
  estado: ReturnType<typeof iniciarPresenca>,
  evento: Evento,
) => transition(maquinaPresenca, estado, evento)[0];
