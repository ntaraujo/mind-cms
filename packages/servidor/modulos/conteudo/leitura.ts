import type {
  AulaId,
  AulaPersistida,
  ArquivoMidiaId,
  ContextoAutenticado,
  CursoDetalhe,
  CursoId,
  CursoPublicadoProgresso,
  DocumentoApoioId,
  FiltroCurso,
  Jornada,
  JornadaComCursos,
  JornadaId,
  ModuloId,
  VersaoConteudoId,
} from "@mind/contrato";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { exigirLinha } from "./gestao";
import {
  aulasPublicadas,
  aulasTopologiaPublicada,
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

export const leitura = (tx: TransacaoComContexto) => {
  const db = tx.consultas;
  const linhasDoCatalogo = (
    filtro:
      | FiltroCurso
      | { readonly jornadaId: JornadaId }
      | { readonly cursosIds: readonly CursoId[] }
      | null,
  ) => {
    const condicao =
      filtro === null
        ? undefined
        : "cursoId" in filtro
          ? eq(cursosPublicados.id, filtro.cursoId)
          : "jornadaId" in filtro
            ? eq(jornadasConteudo.id, filtro.jornadaId)
            : "cursosIds" in filtro
              ? inArray(cursosPublicados.id, [...filtro.cursosIds])
              : eq(
                  cursosPublicados.id,
                  db
                    .select({ cursoId: modulosPublicados.cursoId })
                    .from(modulosPublicados)
                    .innerJoin(
                      aulasTopologiaPublicada,
                      eq(
                        aulasTopologiaPublicada.moduloId,
                        modulosPublicados.id,
                      ),
                    )
                    .innerJoin(
                      aulasPublicadas,
                      eq(
                        aulasPublicadas.aulaId,
                        aulasTopologiaPublicada.aulaId,
                      ),
                    )
                    .where(eq(aulasTopologiaPublicada.aulaId, filtro.aulaId)),
                );

    return db
      .select({
        jornada: jornadasConteudo,
        curso: cursosPublicados,
        modulo: modulosPublicados,
        aulaId: aulasTopologiaPublicada.aulaId,
        // Só os campos do resumo: o corpo da aula fica no banco.
        titulo: sql<AulaPersistida["titulo"]>`${versoesAula.dados}->>'titulo'`,
        tipo: sql<AulaPersistida["tipo"]>`${versoesAula.dados}->>'tipo'`,
        duracaoMinutos: sql<
          AulaPersistida["duracaoMinutos"]
        >`(${versoesAula.dados}->>'duracaoMinutos')::int`,
        segundosDeVideo: sql<number | null>`(
          select sum((bloco->>'duracaoSegundos')::int)::int
          from jsonb_array_elements(${versoesAula.dados}->'blocos') bloco
          where bloco->>'tipo' = 'video'
        )`,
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
        aulasTopologiaPublicada,
        eq(aulasTopologiaPublicada.moduloId, modulosPublicados.id),
      )
      .innerJoin(
        aulasPublicadas,
        eq(aulasPublicadas.aulaId, aulasTopologiaPublicada.aulaId),
      )
      .innerJoin(versoesAula, eq(versoesAula.id, aulasPublicadas.versaoId))
      .where(condicao)
      .orderBy(
        asc(jornadasConteudo.id),
        asc(sql`${cursosPublicados.dados}->>'titulo'`),
        asc(cursosPublicados.id),
        asc(modulosPublicados.posicao),
        asc(aulasTopologiaPublicada.posicao),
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
        modulos: Map<ModuloId, { modulo: Linha["modulo"]; aulas: Linha[] }>;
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
      modulo.aulas.push(linha);
    }
    return [...porCurso.values()].map(({ curso: linha, jornada, modulos }) => {
      const modulosComAulas = [...modulos.values()].map(
        ({ modulo, aulas }) => ({
          id: modulo.id,
          titulo: modulo.titulo,
          posicao: modulo.posicao,
          aulas: aulas.map(
            ({ aulaId, titulo, tipo, duracaoMinutos, segundosDeVideo }) => ({
              id: aulaId,
              titulo,
              tipo,
              duracaoMinutos,
              duracaoSegundos: tipo === "video" ? segundosDeVideo : null,
            }),
          ),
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
      const curso: CursoDetalhe = {
        id: linha.id,
        encontro: null,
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
    atividades: (aulasIds: readonly AulaId[]) =>
      db
        .select({
          aulaId: aulasPublicadas.aulaId,
          cursoId: cursosPublicados.id,
          dados: versoesAula.dados,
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
          aulasTopologiaPublicada,
          eq(aulasTopologiaPublicada.moduloId, modulosPublicados.id),
        )
        .innerJoin(
          aulasPublicadas,
          eq(aulasPublicadas.aulaId, aulasTopologiaPublicada.aulaId),
        )
        .innerJoin(versoesAula, eq(versoesAula.id, aulasPublicadas.versaoId))
        .where(inArray(aulasPublicadas.aulaId, aulasIds))
        .pipe(
          Effect.map((linhas) =>
            linhas.map(({ aulaId, cursoId, dados: { blocos } }) => {
              const reflexao = blocos.find((bloco) => bloco.tipo === "reflita");
              const paragrafo = blocos
                .find((bloco) => bloco.tipo === "aplique")
                ?.conteudo.find((no) => no.tipo === "paragrafo");
              return {
                aulaId,
                cursoId,
                perguntaReflexao:
                  reflexao === undefined ? null : reflexao.pergunta,
                paragrafoAplicacao:
                  paragrafo === undefined
                    ? null
                    : paragrafo.trechos.map(({ texto }) => texto).join(""),
              };
            }),
          ),
        ),
    autorizarMidia: (arquivosIds: readonly ArquivoMidiaId[]) =>
      db
        .select({ dadosAula: versoesAula.dados })
        .from(cursosPublicados)
        .innerJoin(
          modulosPublicados,
          eq(modulosPublicados.cursoId, cursosPublicados.id),
        )
        .innerJoin(
          aulasTopologiaPublicada,
          eq(aulasTopologiaPublicada.moduloId, modulosPublicados.id),
        )
        .innerJoin(
          aulasPublicadas,
          eq(aulasPublicadas.aulaId, aulasTopologiaPublicada.aulaId),
        )
        .innerJoin(versoesAula, eq(versoesAula.id, aulasPublicadas.versaoId))
        .pipe(
          Effect.map((linhas) => {
            const referencias = new Set<ArquivoMidiaId>();
            for (const { dadosAula } of linhas) {
              for (const bloco of dadosAula.blocos) {
                switch (bloco.tipo) {
                  case "video":
                    referencias.add(bloco.arquivoId);
                    referencias.add(bloco.legendaId);
                    break;
                  case "imagem":
                  case "material":
                    referencias.add(bloco.arquivoId);
                    break;
                }
              }
            }
            return arquivosIds.filter((arquivoId) =>
              referencias.has(arquivoId),
            );
          }),
        ),
    jornada: (jornadaId: JornadaId) =>
      Effect.gen(function* () {
        const cursos = montar(yield* linhasDoCatalogo({ jornadaId }));
        const { jornada } = yield* exigirLinha(cursos, "jornada", jornadaId);
        return {
          jornada,
          cursos: cursos.map(({ curso }) => resumir(curso)),
        } satisfies JornadaComCursos;
      }),
    jornadaParaConclusao: (jornadaId: JornadaId) =>
      Effect.gen(function* () {
        const cursos = yield* db
          .select({
            cursoId: cursosPublicados.id,
            jornada: jornadasConteudo.dados,
          })
          .from(cursosPublicados)
          .innerJoin(
            jornadasConteudo,
            eq(jornadasConteudo.id, cursosPublicados.jornadaId),
          )
          .where(eq(cursosPublicados.jornadaId, jornadaId))
          .orderBy(asc(cursosPublicados.id));
        const { jornada } = yield* exigirLinha(cursos, "jornada", jornadaId);
        return {
          id: jornadaId,
          titulo: `Jornada ${jornada.nome}`,
          cursos: cursos.map(({ cursoId }) => cursoId),
        };
      }),
    curso: (filtro: FiltroCurso) =>
      Effect.gen(function* () {
        const { curso, jornada } = yield* exigirLinha(
          montar(yield* linhasDoCatalogo(filtro)),
          "cursoId" in filtro ? "curso" : "aula",
          "cursoId" in filtro ? filtro.cursoId : filtro.aulaId,
        );
        return { curso, jornada };
      }),
    cursosParaProgresso: (cursosIds: readonly CursoId[]) =>
      Effect.gen(function* () {
        const montados = montar(yield* linhasDoCatalogo({ cursosIds }));
        // Cada curso pedido tem de estar visível, como numa leitura de `curso`.
        return yield* Effect.forEach(cursosIds, (cursoId) =>
          Effect.gen(function* () {
            const { curso } = yield* exigirLinha(
              montados.filter((item) => item.curso.id === cursoId),
              "curso",
              cursoId,
            );
            return {
              id: curso.id,
              jornadaId: curso.jornadaId,
              titulo: curso.titulo,
              aulas: curso.modulos.flatMap((modulo) =>
                modulo.aulas.map(
                  ({ id, tipo, duracaoMinutos, duracaoSegundos }) =>
                    tipo === "video"
                      ? { id, tipo, duracaoMinutos, duracaoSegundos }
                      : { id, tipo, duracaoMinutos },
                ),
              ),
            } satisfies CursoPublicadoProgresso;
          }),
        );
      }),
    aula: (aulaId: AulaId) =>
      Effect.gen(function* () {
        const { aulas, curso, jornada } = yield* exigirLinha(
          montar(yield* linhasDoCatalogo({ aulaId })),
          "aula",
          aulaId,
        );
        const indice = aulas.findIndex(({ aula }) => aula.aulaId === aulaId);
        const atual = aulas[indice];
        const anterior = indice > 0 ? aulas[indice - 1] : undefined;
        const proxima = aulas[indice + 1];
        const resumo = (item: (typeof aulas)[number] | undefined) => {
          if (item === undefined) return null;
          const { aulaId: id, titulo, tipo, duracaoMinutos } = item.aula;
          return { id, titulo, tipo, duracaoMinutos };
        };
        const { modulo } = yield* exigirLinha(
          atual === undefined ? [] : [atual],
          "aula",
          aulaId,
        );
        // O corpo inteiro só da aula aberta; o catálogo trouxe o resumo.
        const { dados } = yield* exigirLinha(
          yield* db
            .select({ dados: versoesAula.dados })
            .from(aulasPublicadas)
            .innerJoin(
              versoesAula,
              eq(versoesAula.id, aulasPublicadas.versaoId),
            )
            .where(eq(aulasPublicadas.aulaId, aulaId)),
          "aula",
          aulaId,
        );
        return {
          aula: { id: aulaId, ...dados },
          curso: {
            id: curso.id,
            titulo: curso.titulo,
            modulos: curso.modulos,
            jornada,
          },
          modulo,
          anterior: resumo(anterior),
          proxima: resumo(proxima),
        };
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
