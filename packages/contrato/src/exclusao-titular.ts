import { z } from "zod";

import type { ContextoAutenticado } from "./contexto";
import { usuarioIdSchema, type PedidoTitularId } from "./ids";

export const resolucaoExclusaoTitularSchema = z.discriminatedUnion("estado", [
  z.strictObject({
    estado: z.literal("autorizado"),
    usuarioId: usuarioIdSchema,
  }),
  z.strictObject({ estado: z.literal("ja_confirmado") }),
  z.strictObject({ estado: z.literal("invalido") }),
]);
export type ResolucaoExclusaoTitular = z.infer<
  typeof resolucaoExclusaoTitularSchema
>;

export type ResolverExclusaoTitular = (
  contexto: ContextoAutenticado,
  pedidoId: PedidoTitularId,
) => Promise<ResolucaoExclusaoTitular>;
