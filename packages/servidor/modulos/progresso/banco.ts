import type {
  AulaId,
  CertificadoId,
  CursoId,
  EmpresaId,
  JornadaId,
  MatriculaId,
  SituacaoAula,
  ReflexaoId,
  Certificado,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/role";

const porEmpresa = (empresaId: AnyPgColumn) =>
  sql`${empresaId} = current_setting('app.empresa_id', true)`;

const colunaEmpresa = () => text("empresa_id").notNull().$type<EmpresaId>();

const colunaUsuario = () => text("usuario_id").notNull().$type<UsuarioId>();

const colunaData = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "string" });

export const matriculas = pgTable.withRLS(
  "matriculas",
  {
    id: text("id").primaryKey().$type<MatriculaId>(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    situacao: text("situacao").notNull().$type<"ativa" | "concluida">(),
    criadaEm: colunaData("criada_em").notNull(),
    concluidaEm: colunaData("concluida_em"),
  },
  (tabela) => [
    uniqueIndex("matriculas_usuario_curso_unico").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.cursoId,
    ),
    index("matriculas_empresa_usuario_idx").on(
      tabela.empresaId,
      tabela.usuarioId,
    ),
    index("matriculas_empresa_jornada_idx").on(
      tabela.empresaId,
      tabela.jornadaId,
    ),
    pgPolicy("matriculas_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porEmpresa(tabela.empresaId),
      withCheck: porEmpresa(tabela.empresaId),
    }),
  ],
);

export const progressoAulas = pgTable.withRLS(
  "progresso_aulas",
  {
    id: text("id").primaryKey(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    matriculaId: text("matricula_id")
      .notNull()
      .$type<MatriculaId>()
      .references(() => matriculas.id),
    aulaId: text("aula_id").notNull().$type<AulaId>(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    situacao: text("situacao")
      .notNull()
      .$type<Exclude<SituacaoAula, "nao_iniciada">>(),
    posicaoAtualSegundos: integer("posicao_atual_segundos").notNull(),
    tempoAssistidoSegundos: integer("tempo_assistido_segundos").notNull(),
    duracaoTotalSegundos: integer("duracao_total_segundos"),
    iniciadaEm: colunaData("iniciada_em").notNull(),
    concluidaEm: colunaData("concluida_em"),
    atualizadaEm: colunaData("atualizada_em").notNull(),
  },
  (tabela) => [
    uniqueIndex("progresso_aulas_usuario_aula_unico").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.aulaId,
    ),
    index("progresso_aulas_empresa_matricula_idx").on(
      tabela.empresaId,
      tabela.matriculaId,
    ),
    pgPolicy("progresso_aulas_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porEmpresa(tabela.empresaId),
      withCheck: porEmpresa(tabela.empresaId),
    }),
  ],
);

export const conclusoes = pgTable.withRLS(
  "conclusoes",
  {
    id: text("id").primaryKey(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    tipo: text("tipo").notNull().$type<"aula" | Certificado["tipo"]>(),
    alvoId: text("alvo_id").notNull(),
    concluidaEm: colunaData("concluida_em").notNull(),
  },
  (tabela) => [
    uniqueIndex("conclusoes_alvo_unico").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.tipo,
      tabela.alvoId,
    ),
    index("conclusoes_empresa_usuario_idx").on(
      tabela.empresaId,
      tabela.usuarioId,
    ),
    pgPolicy("conclusoes_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porEmpresa(tabela.empresaId),
      withCheck: porEmpresa(tabela.empresaId),
    }),
  ],
);

export const certificados = pgTable.withRLS(
  "certificados",
  {
    id: text("id").primaryKey().$type<CertificadoId>(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    tipo: text("tipo").notNull().$type<Certificado["tipo"]>(),
    alvoId: text("alvo_id").notNull(),
    codigoSelo: text("codigo_selo").notNull(),
    emitidoEm: colunaData("emitido_em").notNull(),
  },
  (tabela) => [
    uniqueIndex("certificados_alvo_unico").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.tipo,
      tabela.alvoId,
    ),
    uniqueIndex("certificados_codigo_selo_unico").on(tabela.codigoSelo),
    index("certificados_empresa_usuario_idx").on(
      tabela.empresaId,
      tabela.usuarioId,
    ),
    pgPolicy("certificados_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porEmpresa(tabela.empresaId),
      withCheck: porEmpresa(tabela.empresaId),
    }),
  ],
);

export const metasSemanais = pgTable.withRLS(
  "metas_semanais",
  {
    id: text("id").primaryKey(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    metaAulasPorSemana: integer("meta_aulas_por_semana").notNull(),
    atualizadaEm: colunaData("atualizada_em").notNull(),
  },
  (tabela) => [
    uniqueIndex("metas_semanais_usuario_unico").on(
      tabela.empresaId,
      tabela.usuarioId,
    ),
    pgPolicy("metas_semanais_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porEmpresa(tabela.empresaId),
      withCheck: porEmpresa(tabela.empresaId),
    }),
  ],
);

export const reflexoes = pgTable.withRLS(
  "reflexoes",
  {
    id: text("id").primaryKey().$type<ReflexaoId>(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    aulaId: text("aula_id").notNull().$type<AulaId>(),
    textoMascarado: text("texto_mascarado").notNull(),
    enviadaEm: colunaData("enviada_em").notNull(),
  },
  (tabela) => [
    index("reflexoes_empresa_usuario_idx").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.enviadaEm,
    ),
    pgPolicy("reflexoes_do_proprio_aluno", {
      for: "all",
      to: papelAplicacao,
      using: sql`${porEmpresa(tabela.empresaId)} and ${tabela.usuarioId} = current_setting('app.usuario_id', true)`,
      withCheck: sql`${porEmpresa(tabela.empresaId)} and ${tabela.usuarioId} = current_setting('app.usuario_id', true)`,
    }),
  ],
);

export type MatriculaBanco = typeof matriculas.$inferSelect;
export type ProgressoAulaBanco = typeof progressoAulas.$inferSelect;
export type ConclusaoBanco = typeof conclusoes.$inferSelect;
export type CertificadoBanco = typeof certificados.$inferSelect;
export type MetaSemanalBanco = typeof metasSemanais.$inferSelect;
export type ReflexaoBanco = typeof reflexoes.$inferSelect;
