import { contrato, leituraRelatorioTutorSchema } from "@mind/contrato";
import artefato from "../../../avaliacao/relatorios/ultimo.json";
import type { criarDefinidores } from "./contexto";

export const criarMockQualidadeTutor = ({
  autenticada,
}: ReturnType<typeof criarDefinidores>) => ({
  ultimoRelatorio: autenticada(contrato.qualidadeTutor.ultimoRelatorio).handler(
    ({ context, errors }) => {
      if (!context.papeis.includes("plataforma")) throw errors.SEM_PERMISSAO();
      return leituraRelatorioTutorSchema.parse(artefato);
    },
  ),
});
