import {
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
  type EventoDominio,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import {
  ServicoBanco,
  type ContextoBanco,
  type TransacaoComContexto,
} from "../banco/servico";

export class EventoInvalido extends Data.TaggedError("EventoInvalido")<{
  readonly causa: ErroEventoInvalido;
}> {}

const usuarioSistema = usuarioIdSchema.parse("sistema");

export const consumirEventos = <A, E, R>(
  corpos: ReadonlyArray<unknown>,
  processar: (evento: EventoDominio) => Effect.Effect<A, E, R>,
) =>
  Effect.forEach(
    corpos,
    (corpo) =>
      Effect.gen(function* () {
        const resultado = eventoDominioSchema.safeParse(corpo);
        if (!resultado.success) {
          return yield* new EventoInvalido({ causa: resultado.error });
        }
        yield* processar(resultado.data);
      }),
    { discard: true },
  );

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

export const registrarRecebimentos = <E, R>(
  corpos: ReadonlyArray<unknown>,
  consumir: ConsumidorTransacional<E, R>,
) =>
  consumirEventos(corpos, (evento) => registrarRecebimento(evento, consumir));
