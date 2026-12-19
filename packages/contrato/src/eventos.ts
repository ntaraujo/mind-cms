import { z } from "zod";
import { registroAuditoriaSolicitadoPayloadSchema } from "./auditoria";

import {
  empresaCriadaPayloadSchema,
  pacoteAlteradoPayloadSchema,
} from "./empresas";
import { empresaIdSchema, eventoDominioIdSchema, usuarioIdSchema } from "./ids";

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

const eventoUsuario = <
  const Tipo extends "usuario.criado" | "usuario.removido",
>(
  tipo: Tipo,
) =>
  envelopeEventoBase.extend({
    tipo: z.literal(tipo),
    payload: z.strictObject({ usuarioId: usuarioIdSchema }),
  });

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  eventoUsuario("usuario.criado"),
  eventoUsuario("usuario.removido"),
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
