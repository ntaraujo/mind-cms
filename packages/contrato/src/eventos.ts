import { z } from "zod";

import { empresaIdSchema, eventoDominioIdSchema } from "./ids";
import {
  aulaConcluidaPayloadSchema,
  aulaIniciadaPayloadSchema,
  cursoConcluidoPayloadSchema,
  inscricaoConfirmadaPayloadSchema,
  matriculaCriadaPayloadSchema,
  presencaRegistradaPayloadSchema,
  tutorRespondidoPayloadSchema,
} from "./metricas";

const envelopeEventoBase = z.strictObject({
  id: eventoDominioIdSchema,
  versao: z.int().positive(),
  empresa: empresaIdSchema,
  ocorridoEm: z.iso.datetime(),
});

const evento = <const Tipo extends string>(tipo: Tipo) =>
  envelopeEventoBase.extend({
    tipo: z.literal(tipo),
    payload: z.never(),
  });

const eventoComPayload = <const Tipo extends string, Payload extends z.ZodType>(
  tipo: Tipo,
  payload: Payload,
) =>
  envelopeEventoBase.extend({
    tipo: z.literal(tipo),
    payload,
  });

const eventoSistemaExemplo = envelopeEventoBase.extend({
  tipo: z.literal("sistema.exemplo"),
  payload: z.strictObject({}),
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  evento("aula.publicada"),
  eventoComPayload("matricula.criada", matriculaCriadaPayloadSchema),
  eventoComPayload("aula.iniciada", aulaIniciadaPayloadSchema),
  eventoComPayload("aula.concluida", aulaConcluidaPayloadSchema),
  eventoComPayload("curso.concluido", cursoConcluidoPayloadSchema),
  evento("trilha.concluida"),
  evento("reflexao.enviada"),
  eventoComPayload("presenca.registrada", presencaRegistradaPayloadSchema),
  eventoComPayload("inscricao.confirmada", inscricaoConfirmadaPayloadSchema),
  evento("evento.agendado"),
  evento("gravacao.anexada"),
  evento("documento_apoio.publicado"),
  eventoComPayload("tutor.respondido", tutorRespondidoPayloadSchema),
  evento("checkin.respondido"),
  evento("sinal.recebido"),
  evento("prioridade.definida"),
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
