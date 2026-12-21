import { questionarioBemEstarSchema } from "@mind/contrato";

import dados from "../conteudo/bem-estar/questionario.json";

export const questionarioDemonstracao = questionarioBemEstarSchema.parse(dados);
