import { z } from "zod";

import { blocoIdSchema, versaoConteudoIdSchema } from "./ids";
import { rotaServico } from "./rota";

export const midiaTutorServicoContrato = {
  lerLegenda: rotaServico((base) =>
    base
      .input(
        z.strictObject({
          blocoId: blocoIdSchema,
          versaoId: versaoConteudoIdSchema,
        }),
      )
      .output(z.strictObject({ webvtt: z.string() })),
  ),
};
