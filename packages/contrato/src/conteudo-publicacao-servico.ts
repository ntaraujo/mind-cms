import {
  publicacaoAtualAulaParaIndiceSchema,
  publicacaoAtualDocumentoParaIndiceSchema,
} from "./conteudo-gestao";
import { rotaServico } from "./rota";

export const conteudoPublicacaoServicoContrato = {
  aulaAtual: rotaServico(
    {
      recurso: "conteudoPublicacaoServico.aulaAtual",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.output(publicacaoAtualAulaParaIndiceSchema),
  ),
  documentoAtual: rotaServico(
    {
      recurso: "conteudoPublicacaoServico.documentoAtual",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.output(publicacaoAtualDocumentoParaIndiceSchema),
  ),
};
