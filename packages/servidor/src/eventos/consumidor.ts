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

export const registrarRecebimentos = <E, R, EP = never, RP = never>(
  corpos: ReadonlyArray<unknown>,
  consumir: (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
  ) => Effect.Effect<void, E, R>,
  aposCommit?: (evento: EventoDominio) => Effect.Effect<void, EP, RP>,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* Effect.forEach(corpos, (corpo) =>
      Effect.gen(function* () {
        const resultado = eventoDominioSchema.safeParse(corpo);
        if (!resultado.success) {
          return yield* Effect.fail(
            new EventoInvalido({ causa: resultado.error }),
          );
        }
        const evento = resultado.data;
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
        if (aposCommit !== undefined) yield* aposCommit(evento);
      }),
    );
  });
