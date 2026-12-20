import { payloadMidiaEnviadaSchema } from "./midia";
import { z } from "zod";

import { configuracaoAlteradaPayloadSchema } from "./configuracao";
import {
  empresaCriadaPayloadSchema,
  pacoteAlteradoPayloadSchema,
} from "./empresas";
import {
  exclusaoUsuarioPayloadSchema,
  expurgoMarcadorPayloadSchema,
  pedidoTitularAtendidoPayloadSchema,
  pedidoTitularCriadoPayloadSchema,
  registroAuditoriaSolicitadoPayloadSchema,
} from "./privacidade";

import {
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  matriculaIdSchema,
  reflexaoIdSchema,
  usuarioIdSchema,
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
/** A reflexão nunca leva o texto do aluno, só a referência. */
const reflexaoEnviada = z.strictObject({
  usuarioId: usuarioIdSchema,
  reflexaoId: reflexaoIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
});
const trilhaConcluida = z.strictObject({
  usuarioId: usuarioIdSchema,
  jornadaId: jornadaIdSchema,
});
const certificadoEmitido = z.strictObject({
  usuarioId: usuarioIdSchema,
  certificadoId: certificadoIdSchema,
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

const eventoMidiaEnviada = envelopeEventoBase.extend({
  tipo: z.literal("midia.enviada"),
  payload: payloadMidiaEnviadaSchema,
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  envelopeEventoBase.extend({
    tipo: z.literal("configuracao.alterada"),
    payload: configuracaoAlteradaPayloadSchema,
  }),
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
  eventoComPayload("matricula.criada", vinculoProgresso),
  eventoComPayload("aula.iniciada", aulaProgresso),
  eventoComPayload("aula.concluida", aulaProgresso),
  eventoComPayload("curso.concluido", vinculoProgresso),
  eventoComPayload("trilha.concluida", trilhaConcluida),
  eventoComPayload("reflexao.enviada", reflexaoEnviada),
  eventoComPayload("certificado.emitido", certificadoEmitido),
  eventoComPayload("presenca.registrada", presencaAoVivo),
  eventoComPayload("inscricao.confirmada", inscricaoAoVivo),
  evento("evento.agendado"),
  evento("gravacao.anexada"),
  evento("documento_apoio.publicado"),
  eventoComPayload("tutor.respondido", respostaTutor),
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
  eventoMidiaEnviada,
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
