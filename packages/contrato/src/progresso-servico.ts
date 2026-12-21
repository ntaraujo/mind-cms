import { z } from "zod";

import { cursoIdSchema } from "./ids";
import { rotaServico } from "./rota";

export const progressoServicoContrato = {
  matriculasRecomendacao: rotaServico((base) =>
    base.output(
      z
        .array(
          z.strictObject({
            cursoId: cursoIdSchema,
            concluidaEm: z.iso.datetime().nullable(),
          }),
        )
        .readonly(),
    ),
  ),
};
