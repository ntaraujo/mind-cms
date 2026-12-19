import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import {
  contextoAutenticadoSchema,
  type ContextoAutenticado,
} from "./contexto";
import { usuarioIdSchema } from "./ids";
import { rotaAutenticada } from "./rota";

export const sessaoAtualSchema = contextoAutenticadoSchema;
export type SessaoAtual = ContextoAutenticado;

export const removerTitularContrato = rotaAutenticada((base) =>
  base.input(z.strictObject({ usuarioId: usuarioIdSchema })).output(z.null()),
);
export type RemoverTitularCliente = ContractRouterClient<
  typeof removerTitularContrato
>;

export const identidadeContrato = {
  sessaoAtual: rotaAutenticada((base) => base.output(sessaoAtualSchema)),
};
