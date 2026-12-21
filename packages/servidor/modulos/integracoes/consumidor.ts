import {
  entregaWebhookIdSchema,
  tipoEventoSaidaSchema,
  type EventoDominio,
  type TipoEventoSaida,
} from "@mind/contrato";
import { and, eq, isNull, lte } from "drizzle-orm";
import { Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";
import { destinosWebhook, entregasWebhook } from "./schema";

type EventoExportavel = Extract<EventoDominio, { tipo: TipoEventoSaida }>;

const tiposExportaveis: readonly EventoDominio["tipo"][] =
  tipoEventoSaidaSchema.options;
export const exportavel = (evento: EventoDominio): evento is EventoExportavel =>
  tiposExportaveis.includes(evento.tipo);

const payloadExterno = (evento: EventoExportavel) => {
  switch (evento.tipo) {
    case "aula.publicada":
    case "reflexao.enviada":
    case "checkin.respondido":
      return {};
    case "trilha.concluida": {
      const { usuarioId, jornadaId } = evento.payload;
      return { usuarioId, jornadaId };
    }
    case "matricula.criada": {
      const { usuarioId, jornadaId, cursoId, matriculaId } = evento.payload;
      return { usuarioId, jornadaId, cursoId, matriculaId };
    }
    case "aula.iniciada": {
      const { usuarioId, jornadaId, cursoId, matriculaId, aulaId, ordemAula } =
        evento.payload;
      return { usuarioId, jornadaId, cursoId, matriculaId, aulaId, ordemAula };
    }
    case "aula.concluida": {
      const {
        usuarioId,
        jornadaId,
        cursoId,
        matriculaId,
        aulaId,
        ordemAula,
        tempoAssistidoSegundos,
      } = evento.payload;
      return {
        usuarioId,
        jornadaId,
        cursoId,
        matriculaId,
        aulaId,
        ordemAula,
        tempoAssistidoSegundos,
      };
    }
    case "presenca.registrada": {
      const { usuarioId, eventoId, jornadaId, cursoId, aulaId } =
        evento.payload;
      return { usuarioId, eventoId, jornadaId, cursoId, aulaId };
    }
  }
};

const corpoWebhook = (evento: EventoExportavel) => {
  const { id, empresa, tipo, versao, ocorridoEm } = evento;
  return JSON.stringify({
    id,
    empresa,
    tipo,
    versao,
    ocorridoEm,
    payload: payloadExterno(evento),
  });
};

export const gravarEntregasDoEvento = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    if (!exportavel(evento)) return;
    const { consultas } = transacao;
    const destinos = yield* consultas
      .select({
        id: destinosWebhook.id,
        eventos: destinosWebhook.eventos,
      })
      .from(destinosWebhook)
      .where(
        and(
          isNull(destinosWebhook.removidoEm),
          lte(destinosWebhook.criadoEm, evento.ocorridoEm),
        ),
      );
    const destinosAssinantes = destinos.filter(({ eventos }) =>
      eventos.includes(evento.tipo),
    );
    if (destinosAssinantes.length === 0) return;
    const corpo = corpoWebhook(evento);
    yield* consultas
      .insert(entregasWebhook)
      .values(
        destinosAssinantes.map(
          ({ id }): typeof entregasWebhook.$inferInsert => ({
            empresaId: evento.empresa,
            id: entregaWebhookIdSchema.parse(crypto.randomUUID()),
            destinoId: id,
            eventoId: evento.id,
            tipo: evento.tipo,
            corpo,
            situacao: "aguardando",
            tentativas: 0,
          }),
        ),
      )
      .onConflictDoNothing();
  });

export const entregasPorPublicar = (
  transacao: TransacaoComContexto,
  evento: EventoExportavel,
) =>
  transacao.consultas
    .select({
      entregaId: entregasWebhook.id,
      empresaId: entregasWebhook.empresaId,
    })
    .from(entregasWebhook)
    .where(
      and(
        eq(entregasWebhook.eventoId, evento.id),
        eq(entregasWebhook.situacao, "aguardando"),
      ),
    );
