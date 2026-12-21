import {
  aulaIdSchema,
  cursoIdSchema,
  documentoApoioIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  versaoConteudoIdSchema,
  type AulaId,
  type ContextoAutenticado,
  type CursoId,
  type DadosAula,
  type DadosCurso,
  type DadosDocumentoApoio,
  type DadosJornada,
  type DadosModulo,
  type DocumentoApoioId,
  type JornadaId,
  type ModuloId,
  type PaginaCursosEntrada,
  type PaginaJornadasEntrada,
} from "@mind/contrato";
import { and, asc, desc, eq, gt, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { executarPublicacao } from "./publicacao";
import {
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
} from "./schema";

export class ConteudoNaoEncontrado extends Data.TaggedError(
  "ConteudoNaoEncontrado",
)<{
  readonly entidade: string;
  readonly id: string;
}> {}
export class OrdemConteudoInvalida extends Data.TaggedError(
  "OrdemConteudoInvalida",
)<{
  readonly idPai: CursoId | ModuloId;
}> {}
export class SemPermissaoConteudo extends Data.TaggedError(
  "SemPermissaoConteudo",
)<{}> {}

export const exigirLinha = <A>(
  linhas: readonly A[],
  entidade: string,
  id: string,
) => {
  const [linha] = linhas;
  return linha === undefined
    ? Effect.fail(new ConteudoNaoEncontrado({ entidade, id }))
    : Effect.succeed(linha);
};

/**
 * Fecha uma página lida com um item a mais: se veio o item a mais, há
 * próxima página, que começa depois do último item entregue.
 */
const paginaPorId = <I extends string, T extends { readonly id: I }>(
  linhas: readonly T[],
  limite: number,
) => {
  const itens = linhas.slice(0, limite);
  const ultimo = itens.at(-1);
  return {
    itens,
    proximoCursor:
      linhas.length > limite && ultimo !== undefined ? { id: ultimo.id } : null,
  };
};

const verificarOrdem = <I extends string>(
  atuais: readonly { readonly id: I }[],
  ordem: readonly I[],
  idPai: CursoId | ModuloId,
) => {
  const ids = new Set(ordem);
  if (
    ids.size !== atuais.length ||
    ids.size !== ordem.length ||
    atuais.some(({ id }) => !ids.has(id))
  ) {
    return Effect.fail(new OrdemConteudoInvalida({ idPai }));
  }
  return Effect.succeed(
    ordem.map((id, indice) => ({ id, posicao: indice + 1 })),
  );
};

const dadosEvento = (contexto: ContextoAutenticado) => ({
  id: eventoDominioIdSchema.parse(crypto.randomUUID()),
  versao: 1,
  empresa: contexto.empresaId,
  ocorridoEm: new Date().toISOString(),
});

export const gestao = (
  contexto: ContextoAutenticado,
  tx: TransacaoComContexto,
) => {
  const db = tx.consultas;
  const verificarJornada = (id: JornadaId) =>
    db
      .select({ id: jornadasConteudo.id })
      .from(jornadasConteudo)
      .where(eq(jornadasConteudo.id, id))
      .for("key share")
      .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "jornada", id)));
  const moduloAtivo = (id: ModuloId) =>
    and(eq(modulosConteudo.id, id), eq(modulosConteudo.rascunhoAtivo, true));
  const modulosAtivos = (id: CursoId) =>
    and(
      eq(modulosConteudo.cursoId, id),
      eq(modulosConteudo.rascunhoAtivo, true),
    );
  const aulaAtiva = (id: AulaId) =>
    and(eq(aulasConteudo.id, id), eq(aulasConteudo.rascunhoAtivo, true));
  const aulasAtivas = (id: ModuloId) =>
    and(eq(aulasConteudo.moduloId, id), eq(aulasConteudo.rascunhoAtivo, true));
  const camposModulo = {
    id: modulosConteudo.id,
    cursoId: modulosConteudo.cursoId,
    titulo: modulosConteudo.titulo,
    posicao: modulosConteudo.posicao,
  };
  const travarCurso = (id: CursoId) =>
    db
      .select({ id: cursosConteudo.id })
      .from(cursosConteudo)
      .where(eq(cursosConteudo.id, id))
      .for("update")
      .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "curso", id)));
  const travarModulo = (id: ModuloId) =>
    db
      .select()
      .from(modulosConteudo)
      .where(moduloAtivo(id))
      .for("update")
      .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "módulo", id)));
  const travarAula = (id: AulaId) =>
    db
      .select()
      .from(aulasConteudo)
      .where(aulaAtiva(id))
      .for("update")
      .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "aula", id)));

  const cursoEditor = (id: CursoId) =>
    db
      .select({
        id: cursosConteudo.id,
        rascunho: cursosConteudo.dados,
        publicado: cursosPublicados.dados,
      })
      .from(cursosConteudo)
      .leftJoin(cursosPublicados, eq(cursosPublicados.id, cursosConteudo.id))
      .where(eq(cursosConteudo.id, id))
      .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "curso", id)));

  const publicadas = alias(versoesAula, "versoes_publicadas");
  const aulasEditor = (condicao: SQL | undefined) =>
    db
      .select({
        id: aulasConteudo.id,
        moduloId: aulasConteudo.moduloId,
        posicao: aulasConteudo.posicao,
        rascunho: versoesAula.dados,
        publicada: publicadas.dados,
        versaoPublicadaId: aulasPublicadas.versaoId,
      })
      .from(aulasConteudo)
      .innerJoin(
        versoesAula,
        and(
          eq(versoesAula.aulaId, aulasConteudo.id),
          eq(versoesAula.publicada, false),
        ),
      )
      .leftJoin(aulasPublicadas, eq(aulasPublicadas.aulaId, aulasConteudo.id))
      .leftJoin(publicadas, eq(publicadas.id, aulasPublicadas.versaoId))
      .where(condicao)
      .orderBy(asc(aulasConteudo.posicao))
      .pipe(
        Effect.map((linhas) =>
          linhas.map(
            ({
              id,
              moduloId,
              posicao,
              rascunho,
              publicada,
              versaoPublicadaId,
            }) => ({
              id,
              moduloId,
              posicao,
              rascunho: { id, ...rascunho },
              publicada: publicada === null ? null : { id, ...publicada },
              versaoPublicadaId,
            }),
          ),
        ),
      );

  const aulaEditor = (id: AulaId) =>
    aulasEditor(aulaAtiva(id)).pipe(
      Effect.flatMap((linhas) => exigirLinha(linhas, "aula", id)),
    );

  return {
    listarJornadas: ({ limite, cursor }: PaginaJornadasEntrada) =>
      db
        .select()
        .from(jornadasConteudo)
        .where(cursor === null ? undefined : gt(jornadasConteudo.id, cursor.id))
        .orderBy(asc(jornadasConteudo.id))
        .limit(limite + 1)
        .pipe(
          Effect.map((linhas) =>
            paginaPorId(
              linhas.map(({ id, dados }) => ({ id, ...dados })),
              limite,
            ),
          ),
        ),
    criarJornada: (dados: DadosJornada) =>
      Effect.gen(function* () {
        const id = jornadaIdSchema.parse(crypto.randomUUID());
        yield* db.insert(jornadasConteudo).values({ id, dados });
        return { id, ...dados };
      }),
    editarJornada: (id: JornadaId, dados: DadosJornada) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .update(jornadasConteudo)
            .set({ dados })
            .where(eq(jornadasConteudo.id, id))
            .returning({ id: jornadasConteudo.id }),
          "jornada",
          id,
        );
        return { id, ...dados };
      }),
    excluirJornada: (id: JornadaId) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .delete(jornadasConteudo)
            .where(eq(jornadasConteudo.id, id))
            .returning({ id: jornadasConteudo.id }),
          "jornada",
          id,
        );
      }),

    listarCursos: ({ limite, cursor, jornadaId }: PaginaCursosEntrada) =>
      db
        .select({
          id: cursosConteudo.id,
          rascunho: cursosConteudo.dados,
          publicado: cursosPublicados.dados,
        })
        .from(cursosConteudo)
        .leftJoin(cursosPublicados, eq(cursosPublicados.id, cursosConteudo.id))
        .where(
          and(
            cursor === null ? undefined : gt(cursosConteudo.id, cursor.id),
            jornadaId === null
              ? undefined
              : eq(cursosConteudo.jornadaId, jornadaId),
          ),
        )
        .orderBy(asc(cursosConteudo.id))
        .limit(limite + 1)
        .pipe(
          Effect.map((linhas) =>
            paginaPorId(
              linhas.map(({ id, rascunho, publicado }) => ({
                id,
                rascunho,
                publicado,
              })),
              limite,
            ),
          ),
        ),
    criarCurso: (dados: DadosCurso) =>
      Effect.gen(function* () {
        yield* verificarJornada(dados.jornadaId);
        const id = cursoIdSchema.parse(crypto.randomUUID());
        yield* db
          .insert(cursosConteudo)
          .values({ id, jornadaId: dados.jornadaId, dados });
        return { id, rascunho: dados, publicado: null };
      }),
    editarCurso: (id: CursoId, dados: DadosCurso) =>
      Effect.gen(function* () {
        yield* verificarJornada(dados.jornadaId);
        yield* exigirLinha(
          yield* db
            .update(cursosConteudo)
            .set({ dados, jornadaId: dados.jornadaId })
            .where(eq(cursosConteudo.id, id))
            .returning({ id: cursosConteudo.id }),
          "curso",
          id,
        );
        return yield* cursoEditor(id);
      }),
    excluirCurso: (id: CursoId) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .delete(cursosConteudo)
            .where(eq(cursosConteudo.id, id))
            .returning({ id: cursosConteudo.id }),
          "curso",
          id,
        );
      }),
    publicarCurso: (id: CursoId) =>
      Effect.gen(function* () {
        yield* travarCurso(id);
        const { rascunho, publicado } = yield* cursoEditor(id);
        const snapshot = { id, jornadaId: rascunho.jornadaId, dados: rascunho };
        yield* executarPublicacao(
          publicado !== null,
          Effect.gen(function* () {
            yield* db
              .insert(cursosPublicados)
              .values(snapshot)
              .onConflictDoUpdate({
                target: cursosPublicados.id,
                set: snapshot,
              });
            const modulos = yield* db
              .select(camposModulo)
              .from(modulosConteudo)
              .where(modulosAtivos(id))
              .for("update");
            const ativosIds = modulos.map(({ id }) => id);
            yield* db
              .delete(modulosPublicados)
              .where(eq(modulosPublicados.cursoId, id));
            if (modulos.length > 0)
              yield* db.insert(modulosPublicados).values(modulos);
            if (ativosIds.length > 0) {
              const aulas = yield* db
                .select({
                  aulaId: aulasConteudo.id,
                  moduloId: aulasConteudo.moduloId,
                  posicao: aulasConteudo.posicao,
                })
                .from(aulasConteudo)
                .where(
                  and(
                    inArray(aulasConteudo.moduloId, ativosIds),
                    eq(aulasConteudo.rascunhoAtivo, true),
                  ),
                );
              if (aulas.length > 0)
                yield* db.insert(aulasTopologiaPublicada).values(aulas);
            }
          }),
          () =>
            tx.registrarEvento({
              ...dadosEvento(contexto),
              tipo: "curso.publicado",
              payload: { cursoId: id },
            }),
        );
        return { id, rascunho, publicado: rascunho };
      }),

    listarModulos: (cursoId: CursoId) =>
      Effect.gen(function* () {
        yield* travarCurso(cursoId);
        return yield* db
          .select(camposModulo)
          .from(modulosConteudo)
          .where(modulosAtivos(cursoId))
          .orderBy(asc(modulosConteudo.posicao));
      }),
    criarModulo: (cursoId: CursoId, dados: DadosModulo) =>
      Effect.gen(function* () {
        yield* travarCurso(cursoId);
        const [ultimo] = yield* db
          .select({ posicao: modulosConteudo.posicao })
          .from(modulosConteudo)
          .where(modulosAtivos(cursoId))
          .orderBy(desc(modulosConteudo.posicao))
          .limit(1);
        const linha = {
          id: moduloIdSchema.parse(crypto.randomUUID()),
          cursoId,
          ...dados,
          posicao: ultimo === undefined ? 1 : ultimo.posicao + 1,
        };
        yield* db.insert(modulosConteudo).values(linha);
        return linha;
      }),
    editarModulo: (id: ModuloId, dados: DadosModulo) =>
      db
        .update(modulosConteudo)
        .set(dados)
        .where(moduloAtivo(id))
        .returning(camposModulo)
        .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "módulo", id))),
    excluirModulo: (id: ModuloId) =>
      Effect.gen(function* () {
        yield* travarModulo(id);
        yield* db
          .update(aulasConteudo)
          .set({ rascunhoAtivo: false })
          .where(aulasAtivas(id));
        yield* exigirLinha(
          yield* db
            .update(modulosConteudo)
            .set({ rascunhoAtivo: false })
            .where(moduloAtivo(id))
            .returning({ id: modulosConteudo.id }),
          "módulo",
          id,
        );
      }),
    reordenarModulos: (cursoId: CursoId, ids: readonly ModuloId[]) =>
      Effect.gen(function* () {
        yield* travarCurso(cursoId);
        const atuais = yield* db
          .select({ id: modulosConteudo.id })
          .from(modulosConteudo)
          .where(modulosAtivos(cursoId))
          .for("update");
        const ordem = yield* verificarOrdem(atuais, ids, cursoId);
        yield* Effect.forEach(
          ordem,
          ({ id, posicao }) =>
            db
              .update(modulosConteudo)
              .set({ posicao })
              .where(eq(modulosConteudo.id, id)),
          { discard: true },
        );
      }),

    listarAulas: (moduloId: ModuloId) =>
      Effect.gen(function* () {
        yield* travarModulo(moduloId);
        return yield* aulasEditor(aulasAtivas(moduloId));
      }),
    criarAula: (moduloId: ModuloId, dados: DadosAula) =>
      Effect.gen(function* () {
        yield* travarModulo(moduloId);
        const [ultimo] = yield* db
          .select({ posicao: aulasConteudo.posicao })
          .from(aulasConteudo)
          .where(aulasAtivas(moduloId))
          .orderBy(desc(aulasConteudo.posicao))
          .limit(1);
        const posicao = ultimo === undefined ? 1 : ultimo.posicao + 1;
        const id = aulaIdSchema.parse(crypto.randomUUID());
        yield* db.insert(aulasConteudo).values({ id, moduloId, posicao });
        yield* db.insert(versoesAula).values({
          id: versaoConteudoIdSchema.parse(crypto.randomUUID()),
          aulaId: id,
          dados,
          publicada: false,
        });
        return {
          id,
          moduloId,
          posicao,
          rascunho: { id, ...dados },
          publicada: null,
          versaoPublicadaId: null,
        };
      }),
    salvarRascunho: (id: AulaId, dados: DadosAula) =>
      Effect.gen(function* () {
        yield* travarAula(id);
        yield* exigirLinha(
          yield* db
            .update(versoesAula)
            .set({ dados })
            .where(
              and(eq(versoesAula.aulaId, id), eq(versoesAula.publicada, false)),
            )
            .returning({ id: versoesAula.id }),
          "rascunho",
          id,
        );
        return yield* aulaEditor(id);
      }),
    publicarAula: (aulaId: AulaId) =>
      Effect.gen(function* () {
        const aula = yield* travarAula(aulaId);
        const { cursoId } = yield* exigirLinha(
          yield* db
            .select({ cursoId: modulosConteudo.cursoId })
            .from(modulosConteudo)
            .where(moduloAtivo(aula.moduloId)),
          "módulo",
          aula.moduloId,
        );
        const { dados } = yield* exigirLinha(
          yield* db
            .select({ dados: versoesAula.dados })
            .from(versoesAula)
            .where(
              and(
                eq(versoesAula.aulaId, aulaId),
                eq(versoesAula.publicada, false),
              ),
            ),
          "rascunho",
          aulaId,
        );
        const versaoId = versaoConteudoIdSchema.parse(crypto.randomUUID());
        const [publicada] = yield* db
          .select({ versaoId: aulasPublicadas.versaoId })
          .from(aulasPublicadas)
          .where(eq(aulasPublicadas.aulaId, aulaId));
        yield* executarPublicacao(
          publicada !== undefined,
          Effect.gen(function* () {
            yield* db
              .insert(versoesAula)
              .values({ id: versaoId, aulaId, dados, publicada: true });
            yield* db
              .insert(aulasPublicadas)
              .values({ aulaId, versaoId })
              .onConflictDoUpdate({
                target: aulasPublicadas.aulaId,
                set: { versaoId },
              });
          }),
          () =>
            tx.registrarEvento({
              ...dadosEvento(contexto),
              tipo: "aula.publicada",
              payload: { aulaId, cursoId, versaoId },
            }),
        );
        return { versaoId };
      }),
    excluirAula: (id: AulaId) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .update(aulasConteudo)
            .set({ rascunhoAtivo: false })
            .where(aulaAtiva(id))
            .returning({ id: aulasConteudo.id }),
          "aula",
          id,
        );
      }),
    reordenarAulas: (moduloId: ModuloId, ids: readonly AulaId[]) =>
      Effect.gen(function* () {
        yield* travarModulo(moduloId);
        const atuais = yield* db
          .select({ id: aulasConteudo.id })
          .from(aulasConteudo)
          .where(aulasAtivas(moduloId))
          .for("update");
        const ordem = yield* verificarOrdem(atuais, ids, moduloId);
        yield* Effect.forEach(
          ordem,
          ({ id, posicao }) =>
            db
              .update(aulasConteudo)
              .set({ posicao })
              .where(eq(aulasConteudo.id, id)),
          { discard: true },
        );
      }),

    listarDocumentos: () =>
      db
        .select({
          id: documentosConteudo.id,
          rascunho: documentosConteudo.dados,
          publicado: versoesDocumento.dados,
        })
        .from(documentosConteudo)
        .leftJoin(
          documentosPublicados,
          eq(documentosPublicados.documentoId, documentosConteudo.id),
        )
        .leftJoin(
          versoesDocumento,
          eq(versoesDocumento.id, documentosPublicados.versaoId),
        )
        .orderBy(asc(documentosConteudo.id)),
    criarDocumento: (dados: DadosDocumentoApoio) =>
      Effect.gen(function* () {
        const id = documentoApoioIdSchema.parse(crypto.randomUUID());
        yield* db.insert(documentosConteudo).values({ id, dados });
        return { id, rascunho: dados, publicado: null };
      }),
    editarDocumento: (id: DocumentoApoioId, dados: DadosDocumentoApoio) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .update(documentosConteudo)
            .set({ dados })
            .where(eq(documentosConteudo.id, id))
            .returning(),
          "documento",
          id,
        );
        const { dados: publicado } = yield* exigirLinha(
          yield* db
            .select({ dados: versoesDocumento.dados })
            .from(documentosConteudo)
            .leftJoin(
              documentosPublicados,
              eq(documentosPublicados.documentoId, documentosConteudo.id),
            )
            .leftJoin(
              versoesDocumento,
              eq(versoesDocumento.id, documentosPublicados.versaoId),
            )
            .where(eq(documentosConteudo.id, id)),
          "documento",
          id,
        );
        return { id, rascunho: dados, publicado };
      }),
    publicarDocumento: (documentoId: DocumentoApoioId) =>
      Effect.gen(function* () {
        const { dados } = yield* exigirLinha(
          yield* db
            .select()
            .from(documentosConteudo)
            .where(eq(documentosConteudo.id, documentoId))
            .for("update"),
          "documento",
          documentoId,
        );
        const versaoId = versaoConteudoIdSchema.parse(crypto.randomUUID());
        const [publicado] = yield* db
          .select({ versaoId: documentosPublicados.versaoId })
          .from(documentosPublicados)
          .where(eq(documentosPublicados.documentoId, documentoId));
        yield* executarPublicacao(
          publicado !== undefined,
          Effect.gen(function* () {
            yield* db
              .insert(versoesDocumento)
              .values({ id: versaoId, documentoId, dados });
            yield* db
              .insert(documentosPublicados)
              .values({ documentoId, versaoId })
              .onConflictDoUpdate({
                target: documentosPublicados.documentoId,
                set: { versaoId },
              });
          }),
          () =>
            tx.registrarEvento({
              ...dadosEvento(contexto),
              tipo: "documento_apoio.publicado",
              payload: { documentoId, versaoId },
            }),
        );
        return { versaoId };
      }),
    excluirDocumento: (id: DocumentoApoioId) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .delete(documentosConteudo)
            .where(eq(documentosConteudo.id, id))
            .returning({ id: documentosConteudo.id }),
          "documento",
          id,
        );
      }),
  };
};
