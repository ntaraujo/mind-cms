import { z } from "zod";

import { empresaIdSchema, usuarioIdSchema } from "./ids";

export const papelSchema = z.enum(["aluno", "admin", "plataforma"]);
export type Papel = z.infer<typeof papelSchema>;

export const contextoAutenticadoSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  empresaId: empresaIdSchema,
  papeis: z.array(papelSchema).readonly(),
});
export type ContextoAutenticado = z.infer<typeof contextoAutenticadoSchema>;

export const contextoChaveApiSchema = z.strictObject({
  empresaId: empresaIdSchema,
  chaveApiId: z.string().min(1),
  escopos: z.array(z.string()).readonly(),
});
export type ContextoChaveApi = z.infer<typeof contextoChaveApiSchema>;
