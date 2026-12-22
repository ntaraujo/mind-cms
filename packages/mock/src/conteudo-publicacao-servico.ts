import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import type { AcervoMock } from "./conteudo-dados";
import type { criarNegacaoIndexacao, Definidores } from "./contexto";

export const criarRotasPublicacaoServicoMock = (
  { comServico }: Definidores,
  acervo: AcervoMock,
  negar: ReturnType<typeof criarNegacaoIndexacao>,
) => ({
  aulaAtual: comServico(contrato.conteudoPublicacaoServico.aulaAtual).handler(
    ({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const { fato } = context;
          if (context.servico !== "tutor" || fato.tipo !== "aula.publicada") {
            return yield* negar(
              context,
              "conteudoPublicacaoServico.aulaAtual",
              errors.SEM_PERMISSAO(),
            );
          }
          const { aulaId, cursoId } = fato.payload;
          const versaoId = acervo.versoesPublicadasAulas.get(aulaId);
          const aula = acervo.aulasPublicadasAtuais.get(aulaId);
          if (versaoId === undefined || aula === undefined || aula === null) {
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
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
        }),
      ),
  ),
  documentoAtual: comServico(
    contrato.conteudoPublicacaoServico.documentoAtual,
  ).handler(({ context, errors }) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const { fato } = context;
        if (
          context.servico !== "tutor" ||
          fato.tipo !== "documento_apoio.publicado"
        ) {
          return yield* negar(
            context,
            "conteudoPublicacaoServico.documentoAtual",
            errors.SEM_PERMISSAO(),
          );
        }
        const versaoId = acervo.documentosPublicadosAtuais.get(
          fato.payload.documentoId,
        );
        if (versaoId === undefined)
          return yield* Effect.fail(errors.NAO_ENCONTRADO());
        const versao = acervo.versoesDocs.get(versaoId);
        if (versao === undefined)
          return yield* Effect.fail(errors.NAO_ENCONTRADO());
        return { versaoId, documento: { id: versao.id, ...versao.dados } };
      }),
    ),
  ),
});
