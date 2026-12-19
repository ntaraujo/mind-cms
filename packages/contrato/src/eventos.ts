import { z } from "zod";

import { empresaIdSchema, eventoDominioIdSchema } from "./ids";
import {
  aulaConcluidaPayloadSchema,
  aulaIniciadaPayloadSchema,
  certificadoEmitidoPayloadSchema,
  cursoConcluidoPayloadSchema,
  matriculaCriadaPayloadSchema,
  presencaRegistradaPayloadSchema,
  reflexaoEnviadaPayloadSchema,
  trilhaConcluidaPayloadSchema,
} from "./progresso";

const envelopeEventoBase = z.strictObject({
  id: eventoDominioIdSchema,
  versao: z.int().positive(),
  empresa: empresaIdSchema,
  ocorridoEm: z.iso.datetime(),
});

const evento = <const Tipo extends string, T extends z.ZodType>(
  tipo: Tipo,
  payload: T,
) =>
  envelopeEventoBase.extend({
    tipo: z.literal(tipo),
    payload,
  });

const eventoSistemaExemplo = evento("sistema.exemplo", z.strictObject({}));

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
  evento("aula.publicada", z.never()),
  evento("matricula.criada", matriculaCriadaPayloadSchema),
  evento("aula.iniciada", aulaIniciadaPayloadSchema),
  evento("aula.concluida", aulaConcluidaPayloadSchema),
  evento("curso.concluido", cursoConcluidoPayloadSchema),
  evento("trilha.concluida", trilhaConcluidaPayloadSchema),
  evento("reflexao.enviada", reflexaoEnviadaPayloadSchema),
  evento("certificado.emitido", certificadoEmitidoPayloadSchema),
  evento("presenca.registrada", presencaRegistradaPayloadSchema),
  evento("evento.agendado", z.never()),
  evento("gravacao.anexada", z.never()),
  evento("documento_apoio.publicado", z.never()),
  evento("tutor.respondido", z.never()),
  evento("checkin.respondido", z.never()),
  evento("sinal.recebido", z.never()),
  evento("prioridade.definida", z.never()),
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
