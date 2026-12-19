import { z } from "zod";

import {
  empresaCriadaPayloadSchema,
  pacoteAlteradoPayloadSchema,
} from "./empresas";
import { empresaIdSchema, eventoDominioIdSchema } from "./ids";

import {
  eventoAgendadoPayloadSchema,
  gravacaoAnexadaPayloadSchema,
  inscricaoConfirmadaPayloadSchema,
  presencaRegistradaPayloadSchema,
} from "./eventos-ao-vivo";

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
) => envelopeEventoBase.extend({ tipo: z.literal(tipo), payload });

const eventoSistemaExemplo = envelopeEventoBase.extend({
  tipo: z.literal("sistema.exemplo"),
  payload: z.strictObject({}),
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  evento("aula.publicada"),
  evento("matricula.criada"),
  evento("aula.iniciada"),
  evento("aula.concluida"),
  evento("trilha.concluida"),
  evento("reflexao.enviada"),
  eventoComPayload("presenca.registrada", presencaRegistradaPayloadSchema),
  eventoComPayload("inscricao.confirmada", inscricaoConfirmadaPayloadSchema),
  eventoComPayload("evento.agendado", eventoAgendadoPayloadSchema),
  eventoComPayload("gravacao.anexada", gravacaoAnexadaPayloadSchema),
  evento("documento_apoio.publicado"),
  evento("tutor.respondido"),
  evento("checkin.respondido"),
  evento("sinal.recebido"),
  evento("prioridade.definida"),
  envelopeEventoBase.extend({
    tipo: z.literal("empresa.criada"),
    payload: empresaCriadaPayloadSchema,
  }),
  envelopeEventoBase.extend({
    tipo: z.literal("pacote.alterado"),
    payload: pacoteAlteradoPayloadSchema,
  }),
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
