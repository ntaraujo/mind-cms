import { z } from "zod";

import {
  empresaCriadaPayloadSchema,
  pacoteAlteradoPayloadSchema,
} from "./empresas";
import { empresaIdSchema, eventoDominioIdSchema } from "./ids";
import {
  exclusaoUsuarioPayloadSchema,
  expurgoMarcadorPayloadSchema,
  pedidoTitularAtendidoPayloadSchema,
  pedidoTitularCriadoPayloadSchema,
  registroAuditoriaSolicitadoPayloadSchema,
} from "./privacidade";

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

const eventoSistemaExemplo = envelopeEventoBase.extend({
  tipo: z.literal("sistema.exemplo"),
  payload: z.strictObject({}),
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  evento("titular.pedido_criado").extend({
    payload: pedidoTitularCriadoPayloadSchema,
  }),
  evento("titular.pedido_atendido").extend({
    payload: pedidoTitularAtendidoPayloadSchema,
  }),
  evento("usuario.removido").extend({ payload: exclusaoUsuarioPayloadSchema }),
  evento("privacidade.exclusao_solicitada").extend({
    payload: exclusaoUsuarioPayloadSchema,
  }),
  evento("privacidade.marcador_expurgo_agendado").extend({
    payload: expurgoMarcadorPayloadSchema,
  }),
  evento("auditoria.registro_solicitado").extend({
    payload: registroAuditoriaSolicitadoPayloadSchema,
  }),
  evento("aula.publicada"),
  evento("matricula.criada"),
  evento("aula.iniciada"),
  evento("aula.concluida"),
  evento("trilha.concluida"),
  evento("reflexao.enviada"),
  evento("presenca.registrada"),
  evento("evento.agendado"),
  evento("gravacao.anexada"),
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
