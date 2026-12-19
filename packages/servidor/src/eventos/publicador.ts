import type { EventoDominio } from "@mind/contrato";
import { Data, Effect, Result } from "effect";

export class ErroPublicacao extends Data.TaggedError("ErroPublicacao")<{
  readonly tipo: EventoDominio["tipo"];
  readonly causa: Error;
}> {}

export class FalhaPublicacaoEventos extends Data.TaggedError(
  "FalhaPublicacaoEventos",
)<{
  readonly causas: ReadonlyArray<ErroPublicacao>;
}> {}

export interface PublicadorEventos {
  readonly publicarTopico: (
    tipo: EventoDominio["tipo"],
    eventos: ReadonlyArray<EventoDominio>,
  ) => Effect.Effect<void, ErroPublicacao>;
}

export const publicarEventosPosCommit = (
  publicador: PublicadorEventos,
  eventos: ReadonlyArray<EventoDominio>,
) =>
  Effect.gen(function* () {
    if (eventos.length === 0) {
      return;
    }
    const porTipo = new Map<EventoDominio["tipo"], Array<EventoDominio>>();
    for (const evento of eventos) {
      const atuais = porTipo.get(evento.tipo);
      if (atuais === undefined) {
        porTipo.set(evento.tipo, [evento]);
      } else {
        atuais.push(evento);
      }
    }
    const resultados = yield* Effect.forEach(
      [...porTipo.entries()],
      ([tipo, eventosDoTipo]) =>
        publicador.publicarTopico(tipo, eventosDoTipo).pipe(Effect.result),
    );
    const causas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (causas.length > 0) {
      return yield* Effect.fail(new FalhaPublicacaoEventos({ causas }));
    }
  });
