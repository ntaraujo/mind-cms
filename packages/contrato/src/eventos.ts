import { checkinRespondidoPayloadSchema } from "./bem-estar";
import {
  eventoAgendadoPayloadSchema,
  gravacaoAnexadaPayloadSchema,
  inscricaoConfirmadaPayloadSchema,
  presencaRegistradaPayloadSchema,
} from "./eventos-ao-vivo";
import { notificacaoEnviadaPayloadSchema } from "./notificacoes";
import {
  prioridadeDefinidaPayloadSchema,
  sinalRecebidoPayloadSchema,
} from "./recomendacao";
import { tutorRespondidoPayloadSchema } from "./tutor";
import { payloadMidiaEnviadaSchema } from "./midia";
import { z } from "zod";

import {
  alvoDaEmpresaConfiguracaoSchema,
  alvoGlobalConfiguracaoSchema,
  configuracaoAlteradaPayloadSchema,
} from "./configuracao";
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
  documentoApoioIdSchema,
  versaoConteudoIdSchema,
  empresaIdSchema,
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

const eventoConfiguracaoGlobal = envelopeEventoBase.extend({
  tipo: z.literal("configuracao.alterada"),
  empresa: z.null(),
  payload: configuracaoAlteradaPayloadSchema.extend({
    alvo: alvoGlobalConfiguracaoSchema,
  }),
});

const eventoConfiguracaoDaEmpresa = envelopeEventoBase
  .extend({
    tipo: z.literal("configuracao.alterada"),
    payload: configuracaoAlteradaPayloadSchema.extend({
      alvo: alvoDaEmpresaConfiguracaoSchema,
    }),
  })
  .refine(({ empresa, payload }) => empresa === payload.alvo.empresaId);

const eventoDaEmpresaSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  evento("usuario.criado").extend({
    payload: z.strictObject({ usuarioId: usuarioIdSchema }),
  }),
  eventoConfiguracaoDaEmpresa,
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
  eventoComPayload(
    "aula.publicada",
    z.strictObject({
      aulaId: aulaIdSchema,
      cursoId: cursoIdSchema,
      versaoId: versaoConteudoIdSchema,
    }),
  ),
  eventoComPayload(
    "curso.publicado",
    z.strictObject({ cursoId: cursoIdSchema }),
  ),
  eventoComPayload("matricula.criada", vinculoProgresso),
  eventoComPayload("aula.iniciada", aulaProgresso),
  eventoComPayload(
    "aula.concluida",
    aulaProgresso.extend({
      tempoAssistidoSegundos: z.number().nonnegative().nullable(),
    }),
  ),
  eventoComPayload("curso.concluido", vinculoProgresso),
  eventoComPayload("trilha.concluida", trilhaConcluida),
  eventoComPayload("reflexao.enviada", reflexaoEnviada),
  eventoComPayload("certificado.emitido", certificadoEmitido),
  eventoComPayload("presenca.registrada", presencaRegistradaPayloadSchema),
  eventoComPayload("inscricao.confirmada", inscricaoConfirmadaPayloadSchema),
  eventoComPayload("evento.agendado", eventoAgendadoPayloadSchema),
  eventoComPayload("gravacao.anexada", gravacaoAnexadaPayloadSchema),
  eventoComPayload(
    "documento_apoio.publicado",
    z.strictObject({
      documentoId: documentoApoioIdSchema,
      versaoId: versaoConteudoIdSchema,
    }),
  ),
  eventoComPayload("tutor.respondido", tutorRespondidoPayloadSchema),
  eventoComPayload("checkin.respondido", checkinRespondidoPayloadSchema),
  eventoComPayload("sinal.recebido", sinalRecebidoPayloadSchema),
  eventoComPayload("prioridade.definida", prioridadeDefinidaPayloadSchema),
  eventoComPayload("notificacao.enviada", notificacaoEnviadaPayloadSchema),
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

export const eventoDominioSchema = z.union([
  eventoDaEmpresaSchema,
  eventoConfiguracaoGlobal,
]);
export type EventoDaEmpresa = z.infer<typeof eventoDaEmpresaSchema>;
export type EventoConfiguracaoGlobal = z.infer<typeof eventoConfiguracaoGlobal>;
export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
