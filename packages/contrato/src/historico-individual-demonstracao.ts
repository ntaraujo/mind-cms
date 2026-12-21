import { z } from "zod";

import { empresaIdSchema, usuarioIdSchema } from "./ids";
import { aplicarMascaramento } from "./mascaramento-privacidade";

const referenciaAulaSchema = z.strictObject({
  cursoSlug: z.string().min(1),
  aula: z.number().int().nonnegative(),
  diasAtras: z.number().nonnegative(),
});

export const historicoIndividualDemonstracaoSchema = z
  .strictObject({
    empresaId: empresaIdSchema,
    usuarioId: usuarioIdSchema,
    matriculas: z.array(
      z.strictObject({
        cursoSlug: z.string().min(1),
        diasAtras: z.number().nonnegative(),
      }),
    ),
    atividades: z.array(
      referenciaAulaSchema.extend({
        fracaoVideo: z.number().min(0).max(1).nullable(),
      }),
    ),
    reflexoes: z.array(
      referenciaAulaSchema.extend({
        texto: z
          .string()
          .min(1)
          .transform((texto) => aplicarMascaramento(texto).saida.texto),
      }),
    ),
  })
  .brand<"HistoricoIndividualDemonstracao">();

export type HistoricoIndividualDemonstracao = z.infer<
  typeof historicoIndividualDemonstracaoSchema
>;
