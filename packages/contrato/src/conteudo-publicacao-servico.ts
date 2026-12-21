import {
  publicacaoAtualAulaParaIndiceSchema,
  publicacaoAtualDocumentoParaIndiceSchema,
} from "./conteudo-gestao";
import { rotaServico } from "./rota";

export const conteudoPublicacaoServicoContrato = {
  aulaAtual: rotaServico((base) =>
    base.output(publicacaoAtualAulaParaIndiceSchema),
  ),
  documentoAtual: rotaServico((base) =>
    base.output(publicacaoAtualDocumentoParaIndiceSchema),
  ),
};
