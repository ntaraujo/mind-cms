import { z } from "zod";
import {
  arquivoMidiaIdSchema,
  duracaoSegundosSchema,
  nomeArquivoSchema,
} from "./midia";

const arquivoCargaMidiaLocalSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    id: arquivoMidiaIdSchema,
    nome: nomeArquivoSchema,
    criadoEm: z.iso.datetime(),
    tipo: z.literal("video"),
    duracaoSegundos: duracaoSegundosSchema.unwrap(),
  }),
  z.strictObject({
    id: arquivoMidiaIdSchema,
    nome: nomeArquivoSchema,
    criadoEm: z.iso.datetime(),
    tipo: z.literal("transcricao"),
    duracaoSegundos: z.null(),
  }),
]);

export const entradaCargaMidiaLocalSchema = z.array(
  arquivoCargaMidiaLocalSchema,
);
export type EntradaCargaMidiaLocal = z.infer<
  typeof entradaCargaMidiaLocalSchema
>;

export const saidaCargaMidiaLocalSchema = z.map(
  arquivoMidiaIdSchema,
  z.string(),
);
export type SaidaCargaMidiaLocal = z.infer<typeof saidaCargaMidiaLocalSchema>;
