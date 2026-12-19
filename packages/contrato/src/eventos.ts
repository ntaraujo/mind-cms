import { z } from "zod";

import { empresaIdSchema, eventoDominioIdSchema } from "./ids";
import { payloadMidiaEnviadaSchema } from "./midia";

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

const eventoMidiaEnviada = envelopeEventoBase.extend({
  tipo: z.literal("midia.enviada"),
  payload: payloadMidiaEnviadaSchema,
});

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
  eventoSistemaExemplo,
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
  eventoMidiaEnviada,
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
export type ErroEventoInvalido = z.ZodError;
