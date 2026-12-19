import { z } from "zod";

import {
  empresaCriadaPayloadSchema,
  pacoteAlteradoPayloadSchema,
} from "./empresas";
import {
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  matriculaIdSchema,
  reflexaoIdSchema,
  usuarioIdSchema,
} from "./ids";

import { presencaRegistradaPayloadSchema } from "./progresso";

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

const eventoComPayload = <
  const Tipo extends string,
  const Payload extends z.core.$ZodLooseShape,
>(
  tipo: Tipo,
  payload: Payload,
) =>
  envelopeEventoBase.extend({
    tipo: z.literal(tipo),
    payload: z.strictObject(payload),
  });

/** Eventos do Progresso. A reflexão nunca leva o texto do aluno. */
const matriculaCriada = eventoComPayload("matricula.criada", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
});
const aulaIniciada = eventoComPayload("aula.iniciada", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  ordemAula: z.int().positive(),
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
const aulaConcluida = eventoComPayload("aula.concluida", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  ordemAula: z.int().positive(),
  usuarioId: usuarioIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
const cursoConcluido = eventoComPayload("curso.concluido", {
  matriculaId: matriculaIdSchema,
  jornadaId: jornadaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
});
const trilhaConcluida = eventoComPayload("trilha.concluida", {
  usuarioId: usuarioIdSchema,
  jornadaId: jornadaIdSchema,
});
const reflexaoEnviada = eventoComPayload("reflexao.enviada", {
  usuarioId: usuarioIdSchema,
  reflexaoId: reflexaoIdSchema,
  aulaId: aulaIdSchema,
});
const certificadoEmitido = eventoComPayload("certificado.emitido", {
  usuarioId: usuarioIdSchema,
  certificadoId: certificadoIdSchema,
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  evento("aula.publicada"),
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
