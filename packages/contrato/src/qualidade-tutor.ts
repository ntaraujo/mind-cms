import { z } from "zod";
import { leituraRelatorioTutorSchema } from "./avaliacao-tutor";
import { rotaAutenticada } from "./rota";

export const qualidadeTutorContrato = {
  ultimoRelatorio: rotaAutenticada(
    {
      recurso: "qualidadeTutor.ultimoRelatorio",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.input(z.strictObject({})).output(leituraRelatorioTutorSchema),
  ),
};
