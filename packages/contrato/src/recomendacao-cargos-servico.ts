import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import { usuarioIdSchema } from "./ids";
import { rotaAutenticada } from "./rota";

export const cargosAdministrativosContrato = rotaAutenticada(
  {
    recurso: "recomendacao.cargosAdministrativos",
    negativa: "dominio",
    leitura: "autorizacao",
  },
  (base) =>
    base
      .input(z.strictObject({ usuarios: z.array(usuarioIdSchema).readonly() }))
      .output(
        z.array(
          z.strictObject({
            usuarioId: usuarioIdSchema,
            cargo: z.string().min(1),
          }),
        ),
      ),
);

export type CargosAdministrativosCliente = ContractRouterClient<
  typeof cargosAdministrativosContrato
>;
