import { leituraRelatorioTutorSchema } from "@mind/contrato";
import artefato from "../../../../avaliacao/relatorios/ultimo.json";

export const lerRelatorioPublicado = () =>
  leituraRelatorioTutorSchema.parse(artefato);
