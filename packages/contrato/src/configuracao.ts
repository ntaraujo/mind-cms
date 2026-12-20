import { z } from "zod";
import type { ContextoAutenticado } from "./contexto";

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

/** Chave de Configuração compartilhada com o contrato de gestão da #8. */
export const valorBemEstarLigadoSchema = z.strictObject({
  chave: z.literal("bemEstarLigado"),
  valor: z.boolean(),
});
export type ValorBemEstarLigado = z.infer<typeof valorBemEstarLigadoSchema>;

/** Leitura interna para os módulos; não expõe a gestão de Configuração ao aluno. */
export type LerBemEstarLigado = (
  contexto: Pick<ContextoAutenticado, "empresaId">,
) => Promise<ValorBemEstarLigado>;
export const configuracaoEscoposApi = {
  ler: "configuracao:ler",
  alterar: "configuracao:alterar",
} as const;
