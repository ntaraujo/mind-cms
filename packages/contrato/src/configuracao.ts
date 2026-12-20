import { z } from "zod";

/** As camadas da configuração, da mais geral para a mais específica. */
export const camadaConfiguracaoSchema = z.enum([
  "padrao",
  "global",
  "empresa",
  "trilha",
  "aluno",
]);
export type CamadaConfiguracao = z.infer<typeof camadaConfiguracaoSchema>;

/**
 * De onde veio uma decisão que o aluno vê. A origem é sempre registrada;
 * `textoVisivel` é o que o aluno lê sobre ela, ou `null` quando a
 * sobrescrita decide não mostrar.
 */
export const origemSchema = z.strictObject({
  camada: camadaConfiguracaoSchema,
  definidaPor: z.string().min(1),
  textoVisivel: z.string().min(1).nullable(),
});
export type Origem = z.infer<typeof origemSchema>;
