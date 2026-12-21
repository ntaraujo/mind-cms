import type {
  ContextoInicialServico,
  ContextoServico,
  FalhaConsumoEventoMock,
} from "@mind/contrato";
import { Effect } from "effect";

import type { EventoIndexacaoTutorMock } from "./indice-tutor";
import type { SaidaEventos } from "./saida";

export const criarCapacidadeIndexacaoMock = (saida: SaidaEventos) => {
  const capacidades = new Map<object, ContextoServico>();
  const autenticar = (capacidade: object) => {
    const contexto = capacidades.get(capacidade);
    return contexto === undefined ? null : contexto;
  };
  const registrar = (
    consumir: (
      evento: EventoIndexacaoTutorMock,
      contexto: ContextoInicialServico,
      signal: AbortSignal,
    ) => Effect.Effect<void, FalhaConsumoEventoMock>,
  ) =>
    saida.ouvirAssincrono((evento, signal) => {
      if (
        evento.tipo !== "aula.publicada" &&
        evento.tipo !== "documento_apoio.publicado"
      ) {
        return Effect.void;
      }
      return Effect.suspend(() => {
        if (signal.aborted) return Effect.interrupt;
        const capacidadeServico = {};
        const revogar = () => {
          capacidades.delete(capacidadeServico);
        };
        capacidades.set(capacidadeServico, { servico: "tutor", fato: evento });
        signal.addEventListener("abort", revogar, { once: true });
        return Effect.suspend(() =>
          consumir(evento, { capacidadeServico }, signal),
        ).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              signal.removeEventListener("abort", revogar);
              revogar();
            }),
          ),
        );
      });
    });
  return { autenticar, registrar };
};
