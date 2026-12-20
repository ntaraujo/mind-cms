import { Data, Effect } from "effect";
import { createMachine, initialTransition, transition } from "xstate";

const maquinaPresenca = createMachine({
  initial: "inserindo",
  states: {
    inserindo: {
      on: {
        inserida: "publicando",
        existenteComDuracao: "complementando",
        existente: "consultando",
      },
    },
    publicando: { on: { publicada: "concluida" } },
    complementando: {
      on: { complementada: "concluida", inalterada: "consultando" },
    },
    consultando: { on: { consultada: "concluida" } },
    concluida: { type: "final" },
  },
});

export class TransicaoPresencaInvalida extends Data.TaggedError(
  "TransicaoPresencaInvalida",
)<{ readonly estado: string; readonly evento: string }> {}

type Estado = ReturnType<typeof initialTransition<typeof maquinaPresenca>>[0];
type Evento =
  | "inserida"
  | "existenteComDuracao"
  | "existente"
  | "publicada"
  | "complementada"
  | "inalterada"
  | "consultada";

const avancar = (estado: Estado, tipo: Evento) => {
  const evento = { type: tipo };
  return estado.can(evento)
    ? Effect.succeed(transition(maquinaPresenca, estado, evento)[0])
    : Effect.fail(
        new TransicaoPresencaInvalida({
          estado: JSON.stringify(estado.value),
          evento: tipo,
        }),
      );
};

const consulta = (estado: Estado) => ({
  consultada: () => avancar(estado, "consultada").pipe(Effect.asVoid),
});

const complemento = (estado: Estado) => ({
  complementada: () => avancar(estado, "complementada").pipe(Effect.asVoid),
  inalterada: () => avancar(estado, "inalterada").pipe(Effect.map(consulta)),
});

const publicacao = (estado: Estado) => ({
  publicada: () => avancar(estado, "publicada").pipe(Effect.asVoid),
});

export const iniciarPresenca = () => {
  const [estado] = initialTransition(maquinaPresenca);
  return {
    inserida: () => avancar(estado, "inserida").pipe(Effect.map(publicacao)),
    existenteComDuracao: () =>
      avancar(estado, "existenteComDuracao").pipe(Effect.map(complemento)),
    existente: () => avancar(estado, "existente").pipe(Effect.map(consulta)),
  };
};
