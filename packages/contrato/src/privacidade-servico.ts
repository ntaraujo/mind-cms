import { z } from "zod";

import { rotaServico } from "./rota";

export const privacidadeServicoContrato = {
  marcadorRecomendacao: rotaServico((base) =>
    base.output(
      z.discriminatedUnion("situacao", [
        z.strictObject({ situacao: z.literal("marcado") }),
        z.strictObject({ situacao: z.literal("nao_marcado") }),
      ]),
    ),
  ),
};
