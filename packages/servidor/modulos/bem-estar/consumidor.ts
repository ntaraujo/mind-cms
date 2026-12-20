import type { EventoDominio } from "@mind/contrato";
import { and, eq, lt } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { bemEstarCheckins, bemEstarConclusoes } from "./schema";

export const consumirEventoBemEstar = (
  tx: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    if (evento.tipo === "trilha.concluida") {
      const {
        empresa: empresaId,
        payload: { usuarioId, jornadaId },
      } = evento;
      const concluidaEm = new Date(evento.ocorridoEm);
      yield* tx.consultas
        .insert(bemEstarConclusoes)
        .values({ empresaId, usuarioId, jornadaId, concluidaEm })
        .onConflictDoUpdate({
          target: [bemEstarConclusoes.empresaId, bemEstarConclusoes.usuarioId],
          set: { jornadaId, concluidaEm },
          setWhere: lt(bemEstarConclusoes.concluidaEm, concluidaEm),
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
