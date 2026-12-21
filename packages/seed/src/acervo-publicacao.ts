import { versaoConteudoIdSchema } from "@mind/contrato";
import { lerAcervoInicial, type ArquivosConteudo } from "@mind/mock";
import { Effect } from "effect";

import type {
  aulasConteudo,
  aulasPublicadas,
  aulasTopologiaPublicada,
  cursosConteudo,
  cursosPublicados,
  documentosConteudo,
  documentosPublicados,
  jornadasConteudo,
  modulosConteudo,
  modulosPublicados,
  versoesAula,
  versoesDocumento,
} from "../../servidor/modulos/conteudo/schema";
import type { montarAgendaLumen } from "./agenda";
import { montarAulasGravacaoDemonstracao } from "./aula-gravacao";
import { montarAulasAoVivo } from "./aulas-ao-vivo";

export const mapearAcervoParaPublicacao = (
  arquivos: ArquivosConteudo,
  agenda: ReturnType<typeof montarAgendaLumen>,
  gravacao: Parameters<typeof montarAulasGravacaoDemonstracao>[1],
) => {
  const publicacoesGravacao = montarAulasGravacaoDemonstracao(agenda, gravacao);
  return lerAcervoInicial(arquivos, [
    ...montarAulasAoVivo(agenda),
    ...publicacoesGravacao,
  ]).pipe(
    Effect.map(
      ({
        jornadas,
        cursos,
        modulos,
        aulas,
        documentos,
        publicacoesAula,
        publicacoesDocumento,
      }) => ({
        aulasPublicadasPosteriormente: agenda.sessoes
          .filter(({ cursoId }) => cursoId === "curso-conversas-dificeis")
          .map(({ aulaId }) => aulaId),
        aulasGravacaoPublicadasPosteriormente: publicacoesGravacao.map(
          ({ aula }) => aula.id,
        ),
        jornadas: jornadas.map(
          ({ id, ...dados }) =>
            ({ id, dados }) satisfies typeof jornadasConteudo.$inferInsert,
        ),
        cursos: cursos.map(
          ({ id, rascunho }) =>
            ({
              id,
              jornadaId: rascunho.jornadaId,
              dados: rascunho,
            }) satisfies typeof cursosConteudo.$inferInsert,
        ),
        cursosPublicados: cursos.flatMap(({ id, publicado }) =>
          publicado === null
            ? []
            : [
                {
                  id,
                  jornadaId: publicado.jornadaId,
                  dados: publicado,
                } satisfies typeof cursosPublicados.$inferInsert,
              ],
        ),
        modulos: modulos.map(
          ({ id, cursoId, titulo, posicao }) =>
            ({
              id,
              cursoId,
              titulo,
              posicao,
              rascunhoAtivo: true,
            }) satisfies typeof modulosConteudo.$inferInsert,
        ),
        modulosPublicados: modulos.map(
          ({ id, cursoId, titulo, posicao }) =>
            ({
              id,
              cursoId,
              titulo,
              posicao,
            }) satisfies typeof modulosPublicados.$inferInsert,
        ),
        aulas: aulas.map(
          ({ id, moduloId, posicao }) =>
            ({
              id,
              moduloId,
              posicao,
              rascunhoAtivo: true,
            }) satisfies typeof aulasConteudo.$inferInsert,
        ),
        versoesAula: [
          ...aulas.map(({ id, rascunho }) => {
            const { id: _id, ...dados } = rascunho;
            return {
              id: versaoConteudoIdSchema.parse(`rascunho-${id}`),
              aulaId: id,
              dados,
              publicada: false,
            } satisfies typeof versoesAula.$inferInsert;
          }),
          ...publicacoesAula.map(({ versaoId, aula }) => {
            const { id, ...dados } = aula;
            return {
              id: versaoId,
              aulaId: id,
              dados,
              publicada: true,
            } satisfies typeof versoesAula.$inferInsert;
          }),
        ],
        aulasPublicadas: publicacoesAula.map(
          ({ aula, versaoId }) =>
            ({
              aulaId: aula.id,
              versaoId,
            }) satisfies typeof aulasPublicadas.$inferInsert,
        ),
        aulasTopologiaPublicada: aulas.map(
          ({ id, moduloId, posicao }) =>
            ({
              aulaId: id,
              moduloId,
              posicao,
            }) satisfies typeof aulasTopologiaPublicada.$inferInsert,
        ),
        documentos: documentos.map(
          ({ id, rascunho }) =>
            ({
              id,
              dados: rascunho,
            }) satisfies typeof documentosConteudo.$inferInsert,
        ),
        versoesDocumento: publicacoesDocumento.map(
          ({ versaoId, documento }) => {
            const { id, ...dados } = documento;
            return {
              id: versaoId,
              documentoId: id,
              dados,
            } satisfies typeof versoesDocumento.$inferInsert;
          },
        ),
        documentosPublicados: publicacoesDocumento.map(
          ({ versaoId, documento }) =>
            ({
              documentoId: documento.id,
              versaoId,
            }) satisfies typeof documentosPublicados.$inferInsert,
        ),
        fontesTutor: {
          aulas: publicacoesAula,
          documentos: publicacoesDocumento,
        },
      }),
    ),
  );
};
