import { questionarioBemEstarSchema } from "@mind/contrato";
import questionario from "../conteudo/bem-estar/questionario.json";

export const questionarioBemEstarDemonstracao =
  questionarioBemEstarSchema.parse(questionario);
