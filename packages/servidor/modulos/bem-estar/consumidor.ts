import type { EventoDominio } from "@mind/contrato";
import { and, eq, lt } from "drizzle-orm";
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
      yield* transacao.consultas
        .insert(bemEstarConclusoes)
        .values({ empresaId, usuarioId, jornadaId, concluidaEm })
        .onConflictDoUpdate({
          target: [bemEstarConclusoes.empresaId, bemEstarConclusoes.usuarioId],
          set: { jornadaId, concluidaEm },
          setWhere: lt(bemEstarConclusoes.concluidaEm, concluidaEm),
        });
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
