import type {
  AulaComContexto,
  AulaId,
  AulaPublicada,
  ContextoAutenticado,
  CursoDetalhe,
  EventoAoVivoResumo,
  CursoId,
  DocumentoApoioId,
  Jornada,
  JornadaComCursos,
  JornadaId,
  ModuloId,
  VersaoConteudoId,
} from "@mind/contrato";
import { and, asc, eq, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { exigirLinha } from "./gestao";
import {
  aulasConteudo,
  cursosPublicados,
  jornadasConteudo,
  modulosPublicados,
  versoesAula,
  versoesDocumento,
} from "./schema";

export interface EscopoCatalogo {
  readonly jornadas: readonly JornadaId[];
  readonly cursos: readonly CursoId[];
}

export class PacoteConteudoIndisponivel extends Data.TaggedError(
  "PacoteConteudoIndisponivel",
)<{}> {}

/** O escopo vem do dono do pacote, não da entrada de uma rota de Conteúdo. */
export type ResolverPacoteConteudo = (
  contexto: ContextoAutenticado,
) => Effect.Effect<EscopoCatalogo, Error>;

export const prepararEscopoConteudo = (
  tx: TransacaoComContexto,
  plataforma: boolean,
  escopo: EscopoCatalogo,
) =>
  tx.consultas.execute(sql`
  select set_config('app.conteudo_plataforma', ${String(plataforma)}, true),
         set_config('app.conteudo_cursos', ${JSON.stringify(escopo.cursos)}, true),
         set_config('app.conteudo_jornadas', ${JSON.stringify(escopo.jornadas)}, true)
`);

export const leitura = (
  tx: TransacaoComContexto,
  encontros: ReadonlyMap<CursoId, EventoAoVivoResumo>,
) => {
  const db = tx.consultas;
  const linhasDoCatalogo = (
    filtro:
      | { readonly cursoId: CursoId }
      | { readonly aulaId: AulaId }
      | { readonly jornadaId: JornadaId }
      | null,
  ) => {
    const condicao =
      filtro === null
        ? undefined
        : "cursoId" in filtro
          ? eq(cursosPublicados.id, filtro.cursoId)
          : "jornadaId" in filtro
            ? eq(jornadasConteudo.id, filtro.jornadaId)
            : eq(
                cursosPublicados.id,
                db
                  .select({ cursoId: modulosPublicados.cursoId })
                  .from(modulosPublicados)
                  .innerJoin(
                    aulasConteudo,
                    eq(aulasConteudo.moduloId, modulosPublicados.id),
                  )
                  .where(eq(aulasConteudo.id, filtro.aulaId)),
              );

    return db
      .select({
        jornada: jornadasConteudo,
        curso: cursosPublicados,
        modulo: modulosPublicados,
        aulaId: aulasConteudo.id,
        dadosAula: versoesAula.dados,
      })
      .from(cursosPublicados)
      .innerJoin(
        jornadasConteudo,
        eq(jornadasConteudo.id, cursosPublicados.jornadaId),
      )
      .innerJoin(
        modulosPublicados,
        eq(modulosPublicados.cursoId, cursosPublicados.id),
      )
      .innerJoin(
        aulasConteudo,
        eq(aulasConteudo.moduloId, modulosPublicados.id),
      )
      .innerJoin(
        versoesAula,
        eq(versoesAula.id, aulasConteudo.versaoPublicadaId),
      )
      .where(condicao)
      .orderBy(
        asc(jornadasConteudo.id),
        asc(sql`${cursosPublicados.dados}->>'titulo'`),
        asc(cursosPublicados.id),
        asc(modulosPublicados.posicao),
        asc(aulasConteudo.posicaoPublicada),
      );
  };

  const montar = (
    linhas: Effect.Success<ReturnType<typeof linhasDoCatalogo>>,
  ) => {
    type Linha = (typeof linhas)[number];
    const porCurso = new Map<
      CursoId,
      {
        curso: Linha["curso"];
        jornada: Jornada;
        modulos: Map<
          ModuloId,
          { modulo: Linha["modulo"]; aulas: AulaPublicada[] }
        >;
      }
    >();
    for (const linha of linhas) {
      let curso = porCurso.get(linha.curso.id);
      if (curso === undefined) {
        curso = {
          curso: linha.curso,
          jornada: { id: linha.jornada.id, ...linha.jornada.dados },
          modulos: new Map(),
        };
        porCurso.set(linha.curso.id, curso);
      }
      let modulo = curso.modulos.get(linha.modulo.id);
      if (modulo === undefined) {
        modulo = { modulo: linha.modulo, aulas: [] };
        curso.modulos.set(linha.modulo.id, modulo);
      }
      modulo.aulas.push({ id: linha.aulaId, ...linha.dadosAula });
    }
    return [...porCurso.values()].map(({ curso: linha, jornada, modulos }) => {
      const modulosComAulas = [...modulos.values()].map(
        ({ modulo, aulas }) => ({
          id: modulo.id,
          titulo: modulo.titulo,
          posicao: modulo.posicao,
          aulas: aulas.map(({ id, titulo, tipo, duracaoMinutos }) => ({
            id,
            titulo,
            tipo,
            duracaoMinutos,
          })),
        }),
      );
      const aulas = [...modulos.values()].flatMap(({ modulo, aulas }) =>
        aulas.map((aula) => ({
          aula,
          modulo: {
            id: modulo.id,
            titulo: modulo.titulo,
            posicao: modulo.posicao,
          },
        })),
      );
      const encontro = encontros.get(linha.id);
      const curso: CursoDetalhe = {
        id: linha.id,
        encontro: encontro === undefined ? null : encontro,
        ...linha.dados,
        modulos: modulosComAulas,
        tipos: [...new Set(aulas.map(({ aula }) => aula.tipo))],
        totalAulas: aulas.length,
      };
      return { curso, jornada, aulas };
    });
  };

  const resumir = (curso: CursoDetalhe) => ({
    id: curso.id,
    jornadaId: curso.jornadaId,
    titulo: curso.titulo,
    subtitulo: curso.subtitulo,
    duracaoMinutos: curso.duracaoMinutos,
    totalAulas: curso.totalAulas,
    encontro: curso.encontro,
    tipos: curso.tipos,
  });

  const catalogo = () =>
    Effect.gen(function* () {
      const porJornada = new Map<
        JornadaId,
        { jornada: Jornada; cursos: ReturnType<typeof resumir>[] }
      >();
      for (const { curso, jornada } of montar(yield* linhasDoCatalogo(null))) {
        const atual = porJornada.get(jornada.id);
        if (atual === undefined) {
          porJornada.set(jornada.id, { jornada, cursos: [resumir(curso)] });
        } else {
          atual.cursos.push(resumir(curso));
        }
      }
      return { jornadas: [...porJornada.values()] };
    });

  return {
    catalogo,
    jornada: (jornadaId: JornadaId) =>
      Effect.gen(function* () {
        const cursos = montar(yield* linhasDoCatalogo({ jornadaId }));
        const { jornada } = yield* exigirLinha(cursos, "jornada", jornadaId);
        return {
          jornada,
          cursos: cursos.map(({ curso }) => resumir(curso)),
        } satisfies JornadaComCursos;
      }),
    curso: (cursoId: CursoId) =>
      Effect.gen(function* () {
        const { curso, jornada } = yield* exigirLinha(
          montar(yield* linhasDoCatalogo({ cursoId })),
          "curso",
          cursoId,
        );
        return { curso, jornada };
      }),
    aula: (aulaId: AulaId) =>
      Effect.gen(function* () {
        const { aulas, curso, jornada } = yield* exigirLinha(
          montar(yield* linhasDoCatalogo({ aulaId })),
          "aula",
          aulaId,
        );
        const indice = aulas.findIndex(({ aula }) => aula.id === aulaId);
        const atual = aulas[indice];
        const anterior = indice > 0 ? aulas[indice - 1] : undefined;
        const proxima = aulas[indice + 1];
        const resumo = (item: (typeof aulas)[number] | undefined) => {
          if (item === undefined) return null;
          const { id, titulo, tipo, duracaoMinutos } = item.aula;
          return { id, titulo, tipo, duracaoMinutos };
        };
        const { aula, modulo } = yield* exigirLinha(
          atual === undefined ? [] : [atual],
          "aula",
          aulaId,
        );
        return {
          aula,
          curso: { id: curso.id, titulo: curso.titulo, jornada },
          modulo,
          anterior: resumo(anterior),
          proxima: resumo(proxima),
        } satisfies AulaComContexto;
      }),
    aulaVersao: (aulaId: AulaId, versaoId: VersaoConteudoId) =>
      Effect.gen(function* () {
        const { dados } = yield* exigirLinha(
          yield* db
            .select({ dados: versoesAula.dados })
            .from(versoesAula)
            .where(
              and(
                eq(versoesAula.id, versaoId),
                eq(versoesAula.aulaId, aulaId),
                eq(versoesAula.publicada, true),
              ),
            ),
          "versão publicada de aula",
          versaoId,
        );
        return { id: aulaId, ...dados };
      }),
    documentoVersao: (
      documentoId: DocumentoApoioId,
      versaoId: VersaoConteudoId,
    ) =>
      Effect.gen(function* () {
        const { dados } = yield* exigirLinha(
          yield* db
            .select({ dados: versoesDocumento.dados })
            .from(versoesDocumento)
            .where(
              and(
                eq(versoesDocumento.id, versaoId),
                eq(versoesDocumento.documentoId, documentoId),
              ),
            ),
          "versão publicada de documento",
          versaoId,
        );
        return { id: documentoId, ...dados };
      }),
  };
};
