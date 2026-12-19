import { z } from "zod";

import { usuarioIdSchema } from "./ids";

export const acaoAuditoriaSchema = z.enum([
  "leitura_sensivel",
  "acesso_negado",
]);
export type AcaoAuditoria = z.infer<typeof acaoAuditoriaSchema>;

export const entradaAuditoriaSchema = z.strictObject({
  acao: acaoAuditoriaSchema,
  recurso: z.string().min(1),
});
export type EntradaAuditoria = z.infer<typeof entradaAuditoriaSchema>;

export const registroAuditoriaSolicitadoPayloadSchema =
  entradaAuditoriaSchema.extend({ usuarioId: usuarioIdSchema });
