import { Effect } from "effect";
import {
  consumirEventos,
  FalhaRecebimento,
  registrarRecebimento,
} from "./consumidor";
import type { criarServicoProgresso } from "../../modulos/progresso/servico";

export const consumirEventosComProgresso = (
  corpos: readonly unknown[],
  progresso: ReturnType<typeof criarServicoProgresso>,
) =>
  consumirEventos(corpos, (evento) =>
    Effect.gen(function* () {
      if (evento.tipo !== "presenca.registrada") {
        return yield* registrarRecebimento(evento, () => Effect.void);
      }
      yield* progresso
        .consumirPresenca(evento)
        .pipe(
          Effect.mapError(
            (causa) => new FalhaRecebimento({ eventoId: evento.id, causa }),
          ),
        );
    }),
  );
