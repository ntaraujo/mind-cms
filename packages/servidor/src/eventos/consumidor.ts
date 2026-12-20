import {
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
  type EventoDominio,
  type EventoDominioId,
} from "@mind/contrato";
import { Data, Effect, Result } from "effect";

import {
  ServicoBanco,
  type ContextoBanco,
  type TransacaoComContexto,
} from "../banco/servico";

export class EventoInvalido extends Data.TaggedError("EventoInvalido")<{
  readonly causa: ErroEventoInvalido;
}> {}

export class FalhaRecebimento<Causa> extends Data.TaggedError(
  "FalhaRecebimento",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Causa;
}> {}

export class FalhaAposCommit<Causa> extends Data.TaggedError(
  "FalhaAposCommit",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Causa;
}> {}

export class FalhaLoteRecebimentos<Falha> extends Data.TaggedError(
  "FalhaLoteRecebimentos",
)<{
  readonly falhas: ReadonlyArray<Falha>;
}> {}

const usuarioSistema = usuarioIdSchema.parse("sistema");

export type AposCommit<E, R> = (
  evento: EventoDominio,
) => Effect.Effect<void, E, R>;

export const consumirEventos = <A, E, R, EP, RP>(
  corpos: ReadonlyArray<unknown>,
  processar: (evento: EventoDominio) => Effect.Effect<A, E, R>,
  aposCommit: AposCommit<EP, RP>,
) =>
  Effect.gen(function* () {
    const resultados = yield* Effect.forEach(corpos, (corpo) =>
      Effect.gen(function* () {
        const resultado = eventoDominioSchema.safeParse(corpo);
        if (!resultado.success) {
          return yield* new EventoInvalido({ causa: resultado.error });
        }
        const evento = resultado.data;
        yield* processar(evento).pipe(
          Effect.mapError(
            (causa) => new FalhaRecebimento({ eventoId: evento.id, causa }),
          ),
        );
        yield* aposCommit(evento).pipe(
          Effect.mapError(
            (causa) => new FalhaAposCommit({ eventoId: evento.id, causa }),
          ),
        );
      }).pipe(Effect.result),
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length > 0) return yield* new FalhaLoteRecebimentos({ falhas });
  });

export const registrarRecebimento = <E, R>(
  evento: EventoDominio,
  consumir: ConsumidorTransacional<E, R>,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const contexto: ContextoBanco = {
      empresaId: evento.empresa,
      usuarioId: usuarioSistema,
    };
    yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        if (yield* transacao.registrarRecebimento(evento)) {
          yield* consumir(transacao, evento);
        }
      }),
    );
  });

export type ConsumidorTransacional<E, R> = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
) => Effect.Effect<void, E, R>;

export const registrarRecebimentos = <E, R, EP, RP>(
  corpos: ReadonlyArray<unknown>,
  consumir: ConsumidorTransacional<E, R>,
  aposCommit: AposCommit<EP, RP>,
) =>
  consumirEventos(
    corpos,
    (evento) => registrarRecebimento(evento, consumir),
    aposCommit,
  );
