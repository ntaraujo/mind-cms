import { z } from "zod";

import { configuracaoEscoposApi } from "./configuracao";
import { escopoPresencaVideo } from "./eventos-ao-vivo";
import { integracoesEscoposApi } from "./integracoes";
import { empresaIdSchema, usuarioIdSchema } from "./ids";

export const papelSchema = z.enum(["aluno", "admin", "plataforma"]);
export type Papel = z.infer<typeof papelSchema>;

export const contextoAutenticadoSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  empresaId: empresaIdSchema,
  papeis: z.array(papelSchema).readonly(),
});
export type ContextoAutenticado = z.infer<typeof contextoAutenticadoSchema>;

export const identidadeServicoRecomendacaoSchema = z.strictObject({
  tipo: z.literal("recomendacao"),
  usuarioId: usuarioIdSchema,
});
export type IdentidadeServicoRecomendacao = z.infer<
  typeof identidadeServicoRecomendacaoSchema
>;

export const escopoChaveApiSchema = z.enum([
  configuracaoEscoposApi.ler,
  configuracaoEscoposApi.alterar,
  escopoPresencaVideo,
  integracoesEscoposApi.ler,
  integracoesEscoposApi.gerenciar,
  integracoesEscoposApi.sinais,
]);
export type EscopoChaveApi = z.infer<typeof escopoChaveApiSchema>;

export const contextoChaveApiSchema = z.strictObject({
  empresaId: empresaIdSchema,
  chaveApiId: z.string().min(1),
  escopos: z.array(escopoChaveApiSchema).readonly(),
});
export type ContextoChaveApi = z.infer<typeof contextoChaveApiSchema>;
