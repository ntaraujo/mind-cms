import { z } from "zod";

import { empresaIdSchema, eventoDominioIdSchema } from "./ids";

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

export const eventoDominioSchema = z.discriminatedUnion("tipo", [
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
]);

export type EventoDominio = z.infer<typeof eventoDominioSchema>;
