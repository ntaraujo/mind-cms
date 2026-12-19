import { z } from "zod";
import { registroAuditoriaSolicitadoPayloadSchema } from "./auditoria";

import {
  aulaIdSchema,
  cursoIdSchema,
  documentoApoioIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  matriculaIdSchema,
  usuarioIdSchema,
  versaoConteudoIdSchema,
} from "./ids";

const vinculoProgresso = z.strictObject({
  matriculaId: matriculaIdSchema,
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
});
const aulaProgresso = vinculoProgresso.extend({
  aulaId: aulaIdSchema,
  ordemAula: z.int().positive(),
});
const inscricaoAoVivo = z.strictObject({
  eventoId: eventoAoVivoIdSchema,
  jornadaId: jornadaIdSchema,
  usuarioId: usuarioIdSchema,
});
const presencaAoVivo = inscricaoAoVivo.extend({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
const respostaTutor = z.strictObject({
  tema: z.string().min(1),
  teveFonte: z.boolean(),
  latenciaMs: z.int().nonnegative(),
});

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
  eventoComPayload("matricula.criada", vinculoProgresso),
  eventoComPayload("aula.iniciada", aulaProgresso),
  eventoComPayload("aula.concluida", aulaProgresso),
  eventoComPayload("curso.concluido", vinculoProgresso),
  evento("trilha.concluida"),
  evento("reflexao.enviada"),
  eventoComPayload("presenca.registrada", presencaAoVivo),
  eventoComPayload("inscricao.confirmada", inscricaoAoVivo),
  evento("evento.agendado"),
  evento("gravacao.anexada"),
  envelopeEventoBase.extend({
    tipo: z.literal("documento_apoio.publicado"),
    payload: z.strictObject({
      documentoId: documentoApoioIdSchema,
      versaoId: versaoConteudoIdSchema,
    }),
  }),
  eventoComPayload("tutor.respondido", respostaTutor),
  evento("checkin.respondido"),
  evento("sinal.recebido"),
  evento("prioridade.definida"),
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
