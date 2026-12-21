import { z } from "zod";
import {
  eventoAoVivoResumoSchema,
  ingressoAoVivoSchema,
  presencaAoVivoSchema,
  sessaoAoVivoSchema,
} from "./eventos-ao-vivo";
import { empresaIdSchema, usuarioIdSchema } from "./ids";

export const agendaDemonstracaoSchema = z.strictObject({
  empresaId: empresaIdSchema,
  eventos: z.array(eventoAoVivoResumoSchema),
  sessoes: z.array(sessaoAoVivoSchema.omit({ gravacaoId: true })),
  inscricoes: z.array(
    ingressoAoVivoSchema.pick({ eventoId: true, confirmadoEm: true }).extend({
      empresaId: empresaIdSchema,
      usuarioId: usuarioIdSchema,
    }),
  ),
  presencas: z.array(
    z.strictObject({
      empresaId: empresaIdSchema,
      usuarioId: usuarioIdSchema,
      presenca: presencaAoVivoSchema,
    }),
  ),
});

export type AgendaDemonstracao = z.infer<typeof agendaDemonstracaoSchema>;
