import type { EmpresaId, UsuarioId } from "@mind/contrato";
import { and, eq } from "drizzle-orm";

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
  listarReflexoes: () =>
    db
      .select()
      .from(reflexoes)
      .where(
        and(
          eq(reflexoes.empresaId, titular.empresaId),
          eq(reflexoes.usuarioId, titular.usuarioId),
        ),
      ),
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
  inserirAula: (dados: typeof aulas.$inferInsert) =>
    db.insert(aulas).values(dados),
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
