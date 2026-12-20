import type { EventoDominio } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { bemEstarCheckins, bemEstarConclusoes, bemEstarTemas } from "./schema";

export class ContextoFatoBemEstarInvalido extends Data.TaggedError(
  "ContextoFatoBemEstarInvalido",
)<{}> {}

export const consumirEventoBemEstar = (
  tx: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    if (
      evento.tipo !== "trilha.concluida" &&
      evento.tipo !== "usuario.removido" &&
      evento.tipo !== "privacidade.exclusao_solicitada"
    )
      return;
    const contexto = tx.contexto;
    if (
      "escopo" in contexto ||
      contexto.empresaId !== evento.empresa ||
      contexto.usuarioId !== evento.payload.usuarioId
    )
      return yield* new ContextoFatoBemEstarInvalido();
    if (evento.tipo === "trilha.concluida") {
      const {
        empresa: empresaId,
        payload: { usuarioId, jornadaId },
      } = evento;
      const concluidaEm = new Date(evento.ocorridoEm);
      yield* tx.consultas
        .insert(bemEstarConclusoes)
        .values({
          empresaId,
          usuarioId,
          jornadaId,
          concluidaEm,
          eventoId: evento.id,
        })
        .onConflictDoNothing({
          target: [
            bemEstarConclusoes.empresaId,
            bemEstarConclusoes.usuarioId,
            bemEstarConclusoes.eventoId,
          ],
        });
    } else if (
      evento.tipo === "usuario.removido" ||
      evento.tipo === "privacidade.exclusao_solicitada"
    ) {
      const {
        empresa,
        payload: { usuarioId },
      } = evento;
      yield* tx.consultas
        .delete(bemEstarTemas)
        .where(
          and(
            eq(bemEstarTemas.empresaId, empresa),
            eq(bemEstarTemas.usuarioId, usuarioId),
          ),
        );
      yield* tx.consultas
        .delete(bemEstarConclusoes)
        .where(
          and(
            eq(bemEstarConclusoes.empresaId, empresa),
            eq(bemEstarConclusoes.usuarioId, usuarioId),
          ),
        );
      yield* tx.consultas
        .delete(bemEstarCheckins)
        .where(
          and(
            eq(bemEstarCheckins.empresaId, empresa),
            eq(bemEstarCheckins.usuarioId, usuarioId),
          ),
        );
    }
  });
