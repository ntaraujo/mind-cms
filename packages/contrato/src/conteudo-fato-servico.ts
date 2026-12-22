import { z } from "zod";

import { jornadaComCursosSchema } from "./conteudo";
import {
  cursoPublicadoProgressoSchema,
  jornadaPublicadaProgressoSchema,
} from "./progresso";
import { rotaServico } from "./rota";

export const conteudoFatoServicoContrato = {
  lembretePorConclusao: rotaServico(
    {
      recurso: "conteudoFatoServico.lembretePorConclusao",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.output(
        z.strictObject({ titulo: z.string(), acao: z.string() }).nullable(),
      ),
  ),
  presenca: rotaServico(
    {
      recurso: "conteudoFatoServico.presenca",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.output(
        z.strictObject({
          curso: cursoPublicadoProgressoSchema,
          jornada: jornadaPublicadaProgressoSchema,
        }),
      ),
  ),
  catalogo: rotaServico(
    {
      recurso: "conteudoFatoServico.catalogo",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.output(
        z.strictObject({
          jornadas: z.array(jornadaComCursosSchema).readonly(),
        }),
      ),
  ),
};
