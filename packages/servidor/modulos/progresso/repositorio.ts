import {
  type AulaId,
  type CursoId,
  type EmpresaId,
  type PaginacaoReflexoes,
  type UsuarioId,
} from "@mind/contrato";
import { and, desc, eq, lt, or } from "drizzle-orm";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { aulas, certificados, matriculas, metas, reflexoes } from "./schema";

export const criarRepositorioProgresso = (
  { consultas: db }: TransacaoComContexto,
  titular: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
) => ({
  listarMatriculas: () =>
    db
      .select()
      .from(matriculas)
      .where(
        and(
          eq(matriculas.empresaId, titular.empresaId),
          eq(matriculas.usuarioId, titular.usuarioId),
        ),
      ),
  lerAula: (aulaId: AulaId) =>
    db
      .select({
        situacao: aulas.situacao,
        posicaoSegundos: aulas.posicaoSegundos,
        trechos: aulas.trechos,
      })
      .from(aulas)
      .where(
        and(
          eq(aulas.empresaId, titular.empresaId),
          eq(aulas.usuarioId, titular.usuarioId),
          eq(aulas.aulaId, aulaId),
        ),
      ),
  listarAulas: () =>
    db
      .select()
      .from(aulas)
      .where(
        and(
          eq(aulas.empresaId, titular.empresaId),
          eq(aulas.usuarioId, titular.usuarioId),
        ),
      ),
  listarCertificados: () =>
    db
      .select()
      .from(certificados)
      .where(
        and(
          eq(certificados.empresaId, titular.empresaId),
          eq(certificados.usuarioId, titular.usuarioId),
        ),
      ),
  lerCertificadoDoCurso: (cursoId: CursoId) =>
    db
      .select({
        id: certificados.id,
        codigoSelo: certificados.codigoSelo,
        emitidoEm: certificados.emitidoEm,
      })
      .from(certificados)
      .where(
        and(
          eq(certificados.empresaId, titular.empresaId),
          eq(certificados.usuarioId, titular.usuarioId),
          eq(certificados.tipo, "curso"),
          eq(certificados.cursoId, cursoId),
        ),
      ),
  /** Uma página do diário, da mais nova para a mais antiga, com um a mais. */
  paginarReflexoes: (
    aulaId: AulaId | null,
    { limite, cursor }: PaginacaoReflexoes,
  ) =>
    db
      .select()
      .from(reflexoes)
      .where(
        and(
          eq(reflexoes.empresaId, titular.empresaId),
          eq(reflexoes.usuarioId, titular.usuarioId),
          aulaId === null ? undefined : eq(reflexoes.aulaId, aulaId),
          cursor === null
            ? undefined
            : or(
                lt(reflexoes.enviadaEm, new Date(cursor.instante)),
                and(
                  eq(reflexoes.enviadaEm, new Date(cursor.instante)),
                  lt(reflexoes.id, cursor.id),
                ),
              ),
        ),
      )
      .orderBy(desc(reflexoes.enviadaEm), desc(reflexoes.id))
      .limit(limite + 1),
  lerMeta: () =>
    db
      .select()
      .from(metas)
      .where(
        and(
          eq(metas.empresaId, titular.empresaId),
          eq(metas.usuarioId, titular.usuarioId),
        ),
      ),
  inserirMatricula: (dados: typeof matriculas.$inferInsert) =>
    db.insert(matriculas).values(dados),
  concluirMatricula: (
    cursoId: typeof matriculas.$inferSelect.cursoId,
    data: Date,
  ) =>
    db
      .update(matriculas)
      .set({ concluidaEm: data })
      .where(
        and(
          eq(matriculas.empresaId, titular.empresaId),
          eq(matriculas.usuarioId, titular.usuarioId),
          eq(matriculas.cursoId, cursoId),
        ),
      ),
  inserirAula: (dados: typeof aulas.$inferInsert) =>
    db.insert(aulas).values(dados),
  atualizarAula: (
    aulaId: typeof aulas.$inferSelect.aulaId,
    dados: Pick<
      typeof aulas.$inferInsert,
      | "situacao"
      | "posicaoSegundos"
      | "trechos"
      | "atualizadaEm"
      | "concluidaEm"
    >,
  ) =>
    db
      .update(aulas)
      .set(dados)
      .where(
        and(
          eq(aulas.empresaId, titular.empresaId),
          eq(aulas.usuarioId, titular.usuarioId),
          eq(aulas.aulaId, aulaId),
        ),
      ),
  inserirCertificado: (dados: typeof certificados.$inferInsert) =>
    db.insert(certificados).values(dados),
  inserirReflexao: (dados: typeof reflexoes.$inferInsert) =>
    db.insert(reflexoes).values(dados),
  gravarMeta: (dados: typeof metas.$inferInsert) =>
    db
      .insert(metas)
      .values(dados)
      .onConflictDoUpdate({
        target: [metas.empresaId, metas.usuarioId],
        set: {
          aulasPorSemana: dados.aulasPorSemana,
          atualizadaEm: dados.atualizadaEm,
        },
      }),
});
