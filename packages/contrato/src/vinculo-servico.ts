import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import { empresaIdSchema, usuarioIdSchema } from "./ids";
import { rotaServico } from "./rota";

export const vinculoPorFatoSchema = z.discriminatedUnion("situacao", [
  z.strictObject({
    situacao: z.literal("ativo"),
    empresaId: empresaIdSchema,
    usuarioId: usuarioIdSchema,
  }),
  z.strictObject({ situacao: z.literal("ausente") }),
]);
export type VinculoPorFato = z.infer<typeof vinculoPorFatoSchema>;

export const vinculoPorFatoContrato = rotaServico((base) =>
  base.output(vinculoPorFatoSchema),
);
export type VinculoPorFatoCliente = ContractRouterClient<
  typeof vinculoPorFatoContrato
>;
