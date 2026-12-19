import {
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import { ServicoBanco, type ContextoBanco } from "../banco/servico";

export class EventoInvalido extends Data.TaggedError("EventoInvalido")<{
  readonly causa: ErroEventoInvalido;
}> {}

const usuarioSistema = usuarioIdSchema.parse("sistema");

export const registrarRecebimentos = (corpos: ReadonlyArray<unknown>) =>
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
          transacao.registrarRecebimento(evento),
        );
      }),
    );
  });
