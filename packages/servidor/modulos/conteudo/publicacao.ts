import { Effect } from "effect";
import { createMachine, transition } from "xstate";

import type { ErroBanco } from "../../src/banco/servico";

const maquinaPublicacao = createMachine({
  id: "publicacao",
  initial: "semPublicacao",
  states: {
    semPublicacao: { on: { PUBLICAR: "persistindo" } },
    comPublicacao: { on: { PUBLICAR: "persistindo" } },
    persistindo: { on: { PERSISTIDO: "registrandoEvento" } },
    registrandoEvento: { on: { EVENTO_REGISTRADO: "comPublicacao" } },
  },
});

export const executarPublicacao = (
  publicada: boolean,
  persistir: Effect.Effect<void, ErroBanco>,
  registrarEvento: () => Effect.Effect<void, ErroBanco>,
) =>
  Effect.gen(function* () {
    const inicial = maquinaPublicacao.resolveState({
      value: publicada ? "comPublicacao" : "semPublicacao",
    });
    let [estado] = transition(maquinaPublicacao, inicial, {
      type: "PUBLICAR",
    });
    while (!estado.matches("comPublicacao")) {
      if (estado.matches("persistindo")) {
        yield* persistir;
        [estado] = transition(maquinaPublicacao, estado, {
          type: "PERSISTIDO",
        });
      } else if (estado.matches("registrandoEvento")) {
        yield* registrarEvento();
        [estado] = transition(maquinaPublicacao, estado, {
          type: "EVENTO_REGISTRADO",
        });
      } else {
        return yield* Effect.die(new Error("Estado inválido na publicação"));
      }
    }
  });
