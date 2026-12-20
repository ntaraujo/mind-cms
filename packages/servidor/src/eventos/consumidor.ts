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
  type ContextoExecucaoBanco,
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

/** Decodifica cada envelope uma vez e preserva as falhas por item do lote. */
export const consumirEventos = <E, R>(
  corpos: ReadonlyArray<unknown>,
  processar: (evento: EventoDominio) => Effect.Effect<void, E, R>,
) =>
  Effect.gen(function* () {
    const resultados = yield* Effect.forEach(corpos, (corpo) =>
      Effect.gen(function* () {
        const resultado = eventoDominioSchema.safeParse(corpo);
        if (!resultado.success) {
          return yield* Effect.fail(
            new EventoInvalido({ causa: resultado.error }),
          );
        }
        yield* processar(resultado.data);
      }).pipe(Effect.result),
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length > 0) return yield* new FalhaLoteRecebimentos({ falhas });
  });

export const registrarRecebimento = <E, R>(
  evento: EventoDominio,
  consumir: (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
  ) => Effect.Effect<void, E, R>,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const contexto: ContextoExecucaoBanco =
      evento.empresa === null
        ? { escopo: "configuracao-global", usuarioId: usuarioSistema }
        : {
            empresaId: evento.empresa,
            usuarioId:
              evento.tipo === "presenca.registrada"
                ? evento.payload.usuarioId
                : usuarioSistema,
          };
    yield* banco
      .executar(contexto, (transacao) =>
        Effect.gen(function* () {
          if (yield* transacao.registrarRecebimento(evento)) {
            yield* consumir(transacao, evento);
          }
        }),
      )
      .pipe(
        Effect.mapError(
          (causa) => new FalhaRecebimento({ eventoId: evento.id, causa }),
        ),
      );
  });

export const registrarRecebimentos = <E, R, EP, RP>(
  corpos: ReadonlyArray<unknown>,
  consumir: (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
  ) => Effect.Effect<void, E, R>,
  aposCommit: (evento: EventoDominio) => Effect.Effect<void, EP, RP>,
) =>
  consumirEventos(corpos, (evento) =>
    Effect.gen(function* () {
      yield* registrarRecebimento(evento, consumir);
      yield* aposCommit(evento).pipe(
        Effect.mapError(
          (causa) => new FalhaAposCommit({ eventoId: evento.id, causa }),
        ),
      );
    }),
  );
