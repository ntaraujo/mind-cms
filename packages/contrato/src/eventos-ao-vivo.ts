import { z } from "zod";

import { eventoAoVivoIdSchema, jornadaIdSchema } from "./ids";

export const modalidadeEventoSchema = z.enum([
  "online",
  "presencial",
  "hibrido",
]);
export type ModalidadeEvento = z.infer<typeof modalidadeEventoSchema>;

/**
 * O que outras telas mostram de um evento ao vivo: o cartão do Início, o
 * selo de live ligada no curso. Agenda, inscrição e ingresso são da #21.
 */
export const eventoAoVivoResumoSchema = z.strictObject({
  id: eventoAoVivoIdSchema,
  jornadaId: jornadaIdSchema,
  titulo: z.string().min(1),
  inicio: z.iso.datetime(),
  duracaoMinutos: z.int().positive(),
  modalidade: modalidadeEventoSchema,
  local: z.string().min(1),
});
export type EventoAoVivoResumo = z.infer<typeof eventoAoVivoResumoSchema>;
