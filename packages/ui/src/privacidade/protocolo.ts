import { z } from "zod";

/**
 * As mensagens entre a tela e o worker do filtro de dados pessoais. O que
 * chega pela porta é decodificado aqui, na fronteira do worker.
 */
export const pedidoFiltroSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("carregar") }),
  z.strictObject({
    tipo: z.literal("detectar"),
    id: z.int().nonnegative(),
    texto: z.string(),
  }),
]);
export type PedidoFiltro = z.infer<typeof pedidoFiltroSchema>;

export const entidadeDetectadaSchema = z.strictObject({
  rotulo: z.string().min(1),
  trecho: z.string().min(1),
  confianca: z.number().min(0).max(1),
});
export type EntidadeDetectada = z.infer<typeof entidadeDetectadaSchema>;

export const respostaFiltroSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("progresso"),
    arquivo: z.string(),
    carregado: z.number().nonnegative(),
    total: z.number().nonnegative(),
  }),
  z.strictObject({
    tipo: z.literal("pronto"),
    dispositivo: z.enum(["webgpu", "wasm"]),
  }),
  z.strictObject({ tipo: z.literal("falhou"), motivo: z.string().min(1) }),
  z.strictObject({
    tipo: z.literal("detectado"),
    id: z.int().nonnegative(),
    entidades: z.array(entidadeDetectadaSchema),
  }),
  z.strictObject({
    tipo: z.literal("falhou_deteccao"),
    id: z.int().nonnegative(),
    motivo: z.string().min(1),
  }),
]);
export type RespostaFiltro = z.infer<typeof respostaFiltroSchema>;

/**
 * O modelo de detecção que roda no aparelho, o candidato principal de
 * docs/modulos/privacidade.md. Trocar de modelo é trocar esta constante.
 */
export const MODELO_FILTRO = "openai/privacy-filter";
