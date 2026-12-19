import { eventoDominioIdSchema, type EventoDominio } from "@mind/contrato";
import { eq } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { auditarEvento } from "./auditoria";
import { consentimentos, pedidosTitular, registrosAuditoria } from "./schema";

export const consumirEventoPrivacidade = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    switch (evento.tipo) {
      case "auditoria.registro_solicitado": {
        yield* auditarEvento(transacao, evento);
        return;
      }
      case "usuario.removido": {
        const { usuarioId } = evento.payload;
        yield* transacao.consultas
          .delete(consentimentos)
          .where(eq(consentimentos.usuarioId, usuarioId));
        yield* transacao.consultas
          .delete(pedidosTitular)
          .where(eq(pedidosTitular.usuarioId, usuarioId));
        yield* transacao.consultas
          .update(pedidosTitular)
          .set({ atendidoPor: null })
          .where(eq(pedidosTitular.atendidoPor, usuarioId));
        yield* transacao.consultas
          .update(registrosAuditoria)
          .set({ usuarioId: null })
          .where(eq(registrosAuditoria.usuarioId, usuarioId));
        yield* transacao.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          empresa: evento.empresa,
          tipo: "privacidade.exclusao_solicitada",
          versao: 1,
          ocorridoEm: new Date().toISOString(),
          payload: { usuarioId },
        });
        return;
      }
      default:
        return;
    }
  });
