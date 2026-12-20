import { z } from "zod";

import { payloadMidiaEnviadaSchema } from "./midia";
import {
  empresaCriadaPayloadSchema,
  pacoteAlteradoPayloadSchema,
} from "./empresas";
import {
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  documentoApoioIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  matriculaIdSchema,
  reflexaoIdSchema,
  usuarioIdSchema,
  versaoConteudoIdSchema,
} from "./ids";

import { checkinRespondidoPayloadSchema } from "./bem-estar";
import { notificacaoEnviadaPayloadSchema } from "./notificacoes";
import {
  eventoAgendadoPayloadSchema,
  gravacaoAnexadaPayloadSchema,
  inscricaoConfirmadaPayloadSchema,
  presencaRegistradaPayloadSchema,
} from "./eventos-ao-vivo";

import {
  exclusaoUsuarioPayloadSchema,
  expurgoMarcadorPayloadSchema,
  pedidoTitularAtendidoPayloadSchema,
  pedidoTitularCriadoPayloadSchema,
  registroAuditoriaSolicitadoPayloadSchema,
} from "./privacidade";

import { tutorRespondidoPayloadSchema } from "./tutor";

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

const eventoUsuario = <const Tipo extends "usuario.criado">(tipo: Tipo) =>
  envelopeEventoBase.extend({
    tipo: z.literal(tipo),
    payload: z.strictObject({ usuarioId: usuarioIdSchema }),
  });

const eventoEstrito = <
  const Tipo extends string,
  const Payload extends z.core.$ZodLooseShape,
>(
  tipo: Tipo,
  payload: Payload,
) => eventoComPayload(tipo, z.strictObject(payload));

/** Eventos do Progresso. A reflexão nunca leva o texto do aluno. */
const matriculaCriada = eventoEstrito("matricula.criada", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
});
const aulaIniciada = eventoEstrito("aula.iniciada", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  ordemAula: z.int().positive(),
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
const aulaConcluida = eventoEstrito("aula.concluida", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  ordemAula: z.int().positive(),
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
const cursoConcluido = eventoEstrito("curso.concluido", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
});
const trilhaConcluida = eventoEstrito("trilha.concluida", {
  usuarioId: usuarioIdSchema,
  jornadaId: jornadaIdSchema,
});
const reflexaoEnviada = eventoEstrito("reflexao.enviada", {
  usuarioId: usuarioIdSchema,
  reflexaoId: reflexaoIdSchema,
  aulaId: aulaIdSchema,
});
const certificadoEmitido = eventoEstrito("certificado.emitido", {
  usuarioId: usuarioIdSchema,
  certificadoId: certificadoIdSchema,
});

const eventoMidiaEnviada = envelopeEventoBase.extend({
  tipo: z.literal("midia.enviada"),
  payload: payloadMidiaEnviadaSchema,
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  eventoUsuario("usuario.criado"),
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
  envelopeEventoBase.extend({
    tipo: z.literal("aula.publicada"),
    payload: z.strictObject({
      aulaId: aulaIdSchema,
      cursoId: cursoIdSchema,
      versaoId: versaoConteudoIdSchema,
    }),
  }),
  envelopeEventoBase.extend({
    tipo: z.literal("curso.publicado"),
    payload: z.strictObject({ cursoId: cursoIdSchema }),
  }),
  matriculaCriada,
  aulaIniciada,
  aulaConcluida,
  cursoConcluido,
  trilhaConcluida,
  reflexaoEnviada,
  certificadoEmitido,
  envelopeEventoBase.extend({
    tipo: z.literal("presenca.registrada"),
    payload: presencaRegistradaPayloadSchema,
  }),
  eventoComPayload("inscricao.confirmada", inscricaoConfirmadaPayloadSchema),
  eventoComPayload("evento.agendado", eventoAgendadoPayloadSchema),
  eventoComPayload("gravacao.anexada", gravacaoAnexadaPayloadSchema),
  envelopeEventoBase.extend({
    tipo: z.literal("documento_apoio.publicado"),
    payload: z.strictObject({
      documentoId: documentoApoioIdSchema,
      versaoId: versaoConteudoIdSchema,
    }),
  }),
  eventoComPayload("tutor.respondido", tutorRespondidoPayloadSchema),
  eventoComPayload("checkin.respondido", checkinRespondidoPayloadSchema),
  eventoComPayload("notificacao.enviada", notificacaoEnviadaPayloadSchema),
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
  eventoMidiaEnviada,
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
