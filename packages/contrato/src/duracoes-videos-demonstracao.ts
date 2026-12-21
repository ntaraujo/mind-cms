import { z } from "zod";

import { arquivoMidiaIdSchema } from "./midia";

export const duracoesVideosDemonstracaoSchema = z
  .record(z.string(), z.int32().positive())
  .transform((duracoes) => Object.entries(duracoes))
  .pipe(z.array(z.tuple([arquivoMidiaIdSchema, z.int32().positive()])))
  .transform((duracoes) => new Map(duracoes));

export type DuracoesVideosDemonstracao = z.infer<
  typeof duracoesVideosDemonstracaoSchema
>;
