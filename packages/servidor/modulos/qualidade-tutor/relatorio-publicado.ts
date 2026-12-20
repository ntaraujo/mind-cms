import {
  type LeituraRelatorioTutor,
  leituraRelatorioTutorSchema,
} from "@mind/contrato";
import artefato from "../../../../avaliacao/relatorios/ultimo.json";

/** O bundle leva apenas o artefato versionado de publicação, não o avaliador. */
export const lerRelatorioPublicado = (): LeituraRelatorioTutor =>
  leituraRelatorioTutorSchema.parse(artefato);
