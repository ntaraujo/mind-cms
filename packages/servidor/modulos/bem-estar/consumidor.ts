import type { EventoDominio } from "@mind/contrato";
import { and, eq, lte } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { bemEstarCheckins, bemEstarConclusoes, bemEstarTemas } from "./schema";

export const consumirEventoBemEstar = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    if (evento.tipo === "trilha.concluida") {
      const {
        empresa: empresaId,
        payload: { usuarioId, jornadaId },
      } = evento;
      const concluidaEm = new Date(evento.ocorridoEm);
      const [inicial] = yield* transacao.consultas
        .select({ id: bemEstarCheckins.id })
        .from(bemEstarCheckins)
        .where(
          and(
            eq(bemEstarCheckins.empresaId, empresaId),
            eq(bemEstarCheckins.usuarioId, usuarioId),
            eq(bemEstarCheckins.momento, "inicial"),
            lte(bemEstarCheckins.respondidoEm, concluidaEm),
          ),
        );
      if (inicial === undefined) return;
      yield* transacao.consultas
        .insert(bemEstarConclusoes)
        .values({ empresaId, usuarioId, jornadaId, concluidaEm })
        .onConflictDoNothing();
    } else if (evento.tipo === "reflexao.enviada") {
      const {
        empresa: empresaId,
        payload: { usuarioId, jornadaId, reflexaoId, tema },
      } = evento;
      if (tema === null) return;
      yield* transacao.consultas
        .insert(bemEstarTemas)
        .values({
          reflexaoId,
          empresaId,
          usuarioId,
          jornadaId,
          tema,
          ocorridoEm: new Date(evento.ocorridoEm),
        })
        .onConflictDoNothing();
    } else if (evento.tipo === "usuario.removido") {
      const {
        empresa,
        payload: { usuarioId },
      } = evento;
      yield* transacao.consultas
        .delete(bemEstarTemas)
        .where(
          and(
            eq(bemEstarTemas.empresaId, empresa),
            eq(bemEstarTemas.usuarioId, usuarioId),
          ),
        );
      yield* transacao.consultas
        .delete(bemEstarConclusoes)
        .where(
          and(
            eq(bemEstarConclusoes.empresaId, empresa),
            eq(bemEstarConclusoes.usuarioId, usuarioId),
          ),
        );
      yield* transacao.consultas
        .delete(bemEstarCheckins)
        .where(
          and(
            eq(bemEstarCheckins.empresaId, empresa),
            eq(bemEstarCheckins.usuarioId, usuarioId),
          ),
        );
    }
  });
