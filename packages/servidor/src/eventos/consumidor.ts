import {
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
  type EventoDominio,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import { ServicoBanco, type ContextoBanco } from "../banco/servico";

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

export const registrarRecebimento = (evento: EventoDominio) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const contexto: ContextoBanco = {
      empresaId: evento.empresa,
      usuarioId: usuarioSistema,
    };
    yield* banco.executar(contexto, (transacao) =>
      transacao.registrarRecebimento(evento),
    );
  });

export const registrarRecebimentos = (corpos: ReadonlyArray<unknown>) =>
  consumirEventos(corpos, registrarRecebimento);
