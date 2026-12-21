import type { EventoDominio, EventoDominioId } from "@mind/contrato";
import { Cause, Data, Effect, Result } from "effect";

import type { eventosSaida } from "../banco/schema";

export type DesfechoPublicacao = NonNullable<
  typeof eventosSaida.$inferSelect.desfechoPublicacao
>;

export class FalhaRegistroDesfecho extends Data.TaggedError(
  "FalhaRegistroDesfecho",
)<{
  readonly causa: Error;
}> {}

export interface PortaDesfechoPublicacao {
  readonly registrarDesfecho: (
    desfecho: DesfechoPublicacao,
  ) => Effect.Effect<void, FalhaRegistroDesfecho>;
}

export class ErroPublicacao extends Data.TaggedError("ErroPublicacao")<{
  readonly tipo: EventoDominio["tipo"];
  readonly causa: Error;
}> {}

export class FalhaPublicacaoTopico extends Data.TaggedError(
  "FalhaPublicacaoTopico",
)<{
  readonly tipo: EventoDominio["tipo"];
  readonly eventos: ReadonlyArray<EventoDominioId>;
  readonly causa: ErroPublicacao;
}> {}

export class FalhaPublicacaoEventos extends Data.TaggedError(
  "FalhaPublicacaoEventos",
)<{
  readonly causas: ReadonlyArray<FalhaPublicacaoTopico>;
}> {}

export class FatoParaPublicacao {
  readonly #evento: EventoDominio;
  readonly #porta: PortaDesfechoPublicacao;

  constructor(
    evento: EventoDominio,
    vincular: (eventoId: EventoDominioId) => PortaDesfechoPublicacao,
  ) {
    this.#evento = structuredClone(evento);
    this.#porta = vincular(this.#evento.id);
    Object.freeze(this);
  }

  get evento() {
    return structuredClone(this.#evento);
  }

  registrarDesfecho(desfecho: DesfechoPublicacao) {
    return this.#porta.registrarDesfecho(desfecho);
  }
}

export interface PublicadorEventos {
  readonly publicarTopico: (
    tipo: EventoDominio["tipo"],
    eventos: ReadonlyArray<EventoDominio>,
  ) => Effect.Effect<void, ErroPublicacao>;
}

export const publicarEventosPosCommit = (
  publicador: PublicadorEventos,
  fatos: ReadonlyArray<FatoParaPublicacao>,
) =>
  Effect.gen(function* () {
    const porTipo = new Map<EventoDominio["tipo"], Array<FatoParaPublicacao>>();
    for (const fato of fatos) {
      const atuais = porTipo.get(fato.evento.tipo);
      if (atuais === undefined) {
        porTipo.set(fato.evento.tipo, [fato]);
      } else {
        atuais.push(fato);
      }
    }
    const resultados = yield* Effect.forEach(
      [...porTipo.entries()],
      ([tipo, fatosDoTipo]) =>
        Effect.gen(function* () {
          const publicacao = yield* publicador
            .publicarTopico(
              tipo,
              fatosDoTipo.map((fato) => fato.evento),
            )
            .pipe(
              Effect.timeout("30 seconds"),
              Effect.catchTag("TimeoutError", (causa) =>
                Effect.fail(new ErroPublicacao({ tipo, causa })),
              ),
              Effect.mapError(
                (causa) =>
                  new FalhaPublicacaoTopico({
                    tipo,
                    eventos: fatosDoTipo.map((fato) => fato.evento.id),
                    causa,
                  }),
              ),
              Effect.result,
            );
          const desfecho = Result.isFailure(publicacao)
            ? Cause.isTimeoutError(publicacao.failure.causa.causa)
              ? "prazo"
              : "falhou"
            : "aceita";
          return yield* Effect.forEach(
            fatosDoTipo,
            (fato) =>
              fato.registrarDesfecho(desfecho).pipe(
                Effect.timeout("30 seconds"),
                Effect.catchTag("TimeoutError", (causa) =>
                  Effect.fail(new FalhaRegistroDesfecho({ causa })),
                ),
                Effect.result,
                Effect.map((registro) => ({
                  eventoId: fato.evento.id,
                  tipo,
                  publicacao,
                  registro,
                })),
              ),
            { concurrency: "unbounded" },
          );
        }),
      { concurrency: "unbounded" },
    );
    return resultados.flat();
  });

export type DesfechoEvento = Effect.Success<
  ReturnType<typeof publicarEventosPosCommit>
>[number];

export type ReceptorDesfecho = (desfecho: DesfechoEvento) => void;
