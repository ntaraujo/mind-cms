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
} from "@mind/contrato";
import { and, asc, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../banco/servico";
import {
  aulasConteudo,
  cursosConteudo,
  cursosPublicados,
  documentosConteudo,
  jornadasConteudo,
  modulosConteudo,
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
      .where(eq(modulosConteudo.id, id))
      .for("update")
      .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "módulo", id)));
  const travarAula = (id: AulaId) =>
    db
      .select()
      .from(aulasConteudo)
      .where(eq(aulasConteudo.id, id))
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

  const aulaEditor = (id: AulaId) =>
    Effect.gen(function* () {
      const linha = yield* exigirLinha(
        yield* db.select().from(aulasConteudo).where(eq(aulasConteudo.id, id)),
        "aula",
        id,
      );
      const rascunho = yield* exigirLinha(
        yield* db
          .select({ dados: versoesAula.dados })
          .from(versoesAula)
          .where(
            and(eq(versoesAula.aulaId, id), eq(versoesAula.publicada, false)),
          ),
        "rascunho",
        id,
      );
      if (linha.versaoPublicadaId === null) {
        return {
          id,
          moduloId: linha.moduloId,
          posicao: linha.posicao,
          rascunho: { id, ...rascunho.dados },
          publicada: null,
        };
      }
      const publicada = yield* exigirLinha(
        yield* db
          .select({ dados: versoesAula.dados })
          .from(versoesAula)
          .where(eq(versoesAula.id, linha.versaoPublicadaId)),
        "versão publicada",
        linha.versaoPublicadaId,
      );
      return {
        id,
        moduloId: linha.moduloId,
        posicao: linha.posicao,
        rascunho: { id, ...rascunho.dados },
        publicada: { id, ...publicada.dados },
      };
    });

  return {
    listarJornadas: () =>
      db
        .select()
        .from(jornadasConteudo)
        .orderBy(asc(jornadasConteudo.id))
        .pipe(
          Effect.map((linhas) =>
            linhas.map(({ id, dados }) => ({ id, ...dados })),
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

    listarCursos: () =>
      db
        .select({
          id: cursosConteudo.id,
          rascunho: cursosConteudo.dados,
          publicado: cursosPublicados.dados,
        })
        .from(cursosConteudo)
        .leftJoin(cursosPublicados, eq(cursosPublicados.id, cursosConteudo.id))
        .orderBy(asc(cursosConteudo.id)),
    criarCurso: (dados: DadosCurso) =>
      Effect.gen(function* () {
        const id = cursoIdSchema.parse(crypto.randomUUID());
        yield* db
          .insert(cursosConteudo)
          .values({ id, jornadaId: dados.jornadaId, dados });
        return { id, rascunho: dados, publicado: null };
      }),
    editarCurso: (id: CursoId, dados: DadosCurso) =>
      Effect.gen(function* () {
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
        const { rascunho } = yield* cursoEditor(id);
        const snapshot = { id, jornadaId: rascunho.jornadaId, dados: rascunho };
        yield* db
          .insert(cursosPublicados)
          .values(snapshot)
          .onConflictDoUpdate({ target: cursosPublicados.id, set: snapshot });
        yield* tx.registrarEvento({
          ...dadosEvento(contexto),
          tipo: "curso.publicado",
          payload: { cursoId: id },
        });
        return { id, rascunho, publicado: rascunho };
      }),

    listarModulos: (cursoId: CursoId) =>
      db
        .select()
        .from(modulosConteudo)
        .where(eq(modulosConteudo.cursoId, cursoId))
        .orderBy(asc(modulosConteudo.posicao)),
    criarModulo: (cursoId: CursoId, dados: DadosModulo) =>
      Effect.gen(function* () {
        yield* travarCurso(cursoId);
        const ordem = yield* db
          .select({ posicao: modulosConteudo.posicao })
          .from(modulosConteudo)
          .where(eq(modulosConteudo.cursoId, cursoId))
          .orderBy(asc(modulosConteudo.posicao));
        const ultimo = ordem.at(-1);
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
        .where(eq(modulosConteudo.id, id))
        .returning()
        .pipe(Effect.flatMap((linhas) => exigirLinha(linhas, "módulo", id))),
    excluirModulo: (id: ModuloId) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .delete(modulosConteudo)
            .where(eq(modulosConteudo.id, id))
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
          .where(eq(modulosConteudo.cursoId, cursoId))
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
        const ids = yield* db
          .select({ id: aulasConteudo.id })
          .from(aulasConteudo)
          .where(eq(aulasConteudo.moduloId, moduloId))
          .orderBy(asc(aulasConteudo.posicao));
        return yield* Effect.forEach(ids, ({ id }) => aulaEditor(id));
      }),
    criarAula: (moduloId: ModuloId, dados: DadosAula) =>
      Effect.gen(function* () {
        yield* travarModulo(moduloId);
        const ordem = yield* db
          .select({ posicao: aulasConteudo.posicao })
          .from(aulasConteudo)
          .where(eq(aulasConteudo.moduloId, moduloId))
          .orderBy(asc(aulasConteudo.posicao));
        const ultimo = ordem.at(-1);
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
            .where(eq(modulosConteudo.id, aula.moduloId)),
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
        yield* db
          .insert(versoesAula)
          .values({ id: versaoId, aulaId, dados, publicada: true });
        yield* db
          .update(aulasConteudo)
          .set({ versaoPublicadaId: versaoId })
          .where(eq(aulasConteudo.id, aulaId));
        yield* tx.registrarEvento({
          ...dadosEvento(contexto),
          tipo: "aula.publicada",
          payload: { aulaId, cursoId, versaoId },
        });
        return { versaoId };
      }),
    excluirAula: (id: AulaId) =>
      Effect.gen(function* () {
        yield* exigirLinha(
          yield* db
            .delete(aulasConteudo)
            .where(eq(aulasConteudo.id, id))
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
          .where(eq(aulasConteudo.moduloId, moduloId))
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
          versoesDocumento,
          eq(versoesDocumento.id, documentosConteudo.versaoPublicadaId),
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
        const linha = yield* exigirLinha(
          yield* db
            .update(documentosConteudo)
            .set({ dados })
            .where(eq(documentosConteudo.id, id))
            .returning(),
          "documento",
          id,
        );
        if (linha.versaoPublicadaId === null)
          return { id, rascunho: dados, publicado: null };
        const { dados: publicado } = yield* exigirLinha(
          yield* db
            .select()
            .from(versoesDocumento)
            .where(eq(versoesDocumento.id, linha.versaoPublicadaId)),
          "versão",
          linha.versaoPublicadaId,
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
        yield* db
          .insert(versoesDocumento)
          .values({ id: versaoId, documentoId, dados });
        yield* db
          .update(documentosConteudo)
          .set({ versaoPublicadaId: versaoId })
          .where(eq(documentosConteudo.id, documentoId));
        yield* tx.registrarEvento({
          ...dadosEvento(contexto),
          tipo: "documento_apoio.publicado",
          payload: { documentoId, versaoId },
        });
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
