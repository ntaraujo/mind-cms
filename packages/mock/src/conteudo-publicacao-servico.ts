import { contrato } from "@mind/contrato";

import type { AcervoMock } from "./conteudo-dados";
import type { Definidores } from "./contexto";

export const criarRotasPublicacaoServicoMock = (
  { comServico }: Definidores,
  acervo: AcervoMock,
) => ({
  aulaAtual: comServico(contrato.conteudoPublicacaoServico.aulaAtual).handler(
    ({ context, errors }) => {
      const { fato } = context;
      if (context.servico !== "tutor" || fato.tipo !== "aula.publicada") {
        throw errors.SEM_PERMISSAO();
      }
      const { aulaId, cursoId } = fato.payload;
      const versaoId = acervo.versoesPublicadasAulas.get(aulaId);
      const aula = acervo.aulasPublicadasAtuais.get(aulaId);
      if (versaoId === undefined || aula === undefined || aula === null) {
        throw errors.NAO_ENCONTRADO();
      }
      const curso = acervo.cursos.get(cursoId);
      return {
        aula,
        cursoId,
        jornadaId:
          curso === undefined || curso.publicado === null
            ? null
            : curso.publicado.jornadaId,
        versaoId,
      };
    },
  ),
  documentoAtual: comServico(
    contrato.conteudoPublicacaoServico.documentoAtual,
  ).handler(({ context, errors }) => {
    const { fato } = context;
    if (
      context.servico !== "tutor" ||
      fato.tipo !== "documento_apoio.publicado"
    ) {
      throw errors.SEM_PERMISSAO();
    }
    const versaoId = acervo.documentosPublicadosAtuais.get(
      fato.payload.documentoId,
    );
    if (versaoId === undefined) throw errors.NAO_ENCONTRADO();
    const versao = acervo.versoesDocs.get(versaoId);
    if (versao === undefined) throw errors.NAO_ENCONTRADO();
    return { versaoId, documento: { id: versao.id, ...versao.dados } };
  }),
});
