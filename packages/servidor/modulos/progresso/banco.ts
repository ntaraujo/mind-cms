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
  SeloPublico,
  TrechoAssistido,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  jsonb,
  integer,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import type { SituacaoMatricula } from "./maquinas";

import { papelAplicacao } from "../../src/banco/papel";

const porEmpresa = (empresaId: AnyPgColumn) =>
  sql`${empresaId} = current_setting('app.empresa_id', true)`;

const porTitular = (empresaId: AnyPgColumn, usuarioId: AnyPgColumn) =>
  sql`current_setting('app.escopo', true) = 'empresa' and ${porEmpresa(empresaId)} and ${usuarioId} = current_setting('app.usuario_id', true)`;

const porAlvoAdministrativo = (
  empresaId: AnyPgColumn,
  usuarioId: AnyPgColumn,
) =>
  sql`${porEmpresa(empresaId)} and current_setting('app.escopo', true) = concat('progresso-admin:', ${usuarioId})`;

const colunaEmpresa = () => text("empresa_id").notNull().$type<EmpresaId>();

const colunaUsuario = () => text("usuario_id").notNull().$type<UsuarioId>();

const colunaData = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "date" });

export const matriculas = pgTable.withRLS(
  "matriculas",
  {
    id: text("id").primaryKey().$type<MatriculaId>(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    situacao: text("situacao")
      .notNull()
      .$type<Exclude<SituacaoMatricula, "nao_matriculada">>(),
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
    pgPolicy("matriculas_leitura_admin_alvo", {
      for: "select",
      to: papelAplicacao,
      using: porAlvoAdministrativo(tabela.empresaId, tabela.usuarioId),
    }),
    pgPolicy("matriculas_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porTitular(tabela.empresaId, tabela.usuarioId),
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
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
    posicaoAtualSegundos: doublePrecision("posicao_atual_segundos").notNull(),
    tempoAssistidoSegundos: doublePrecision(
      "tempo_assistido_segundos",
    ).notNull(),
    trechosAssistidos: jsonb("trechos_assistidos")
      .$type<readonly TrechoAssistido[]>()
      .notNull(),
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
    pgPolicy("progresso_aulas_leitura_admin_alvo", {
      for: "select",
      to: papelAplicacao,
      using: porAlvoAdministrativo(tabela.empresaId, tabela.usuarioId),
    }),
    pgPolicy("progresso_aulas_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porTitular(tabela.empresaId, tabela.usuarioId),
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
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
      using: porTitular(tabela.empresaId, tabela.usuarioId),
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
    }),
  ],
);

export const certificados = pgTable.withRLS(
  "certificados",
  {
    id: text("id").primaryKey().$type<CertificadoId>(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    alvo: jsonb("alvo")
      .notNull()
      .$type<
        | Pick<Extract<Certificado, { tipo: "curso" }>, "tipo" | "cursoId">
        | Pick<Extract<Certificado, { tipo: "jornada" }>, "tipo" | "jornadaId">
      >(),
    codigoSelo: text("codigo_selo").notNull(),
    emitidoEm: colunaData("emitido_em").notNull(),
  },
  (tabela) => [
    uniqueIndex("certificados_alvo_unico").on(
      tabela.empresaId,
      tabela.usuarioId,
      sql`(${tabela.alvo}->>'tipo')`,
      sql`(coalesce(${tabela.alvo}->>'cursoId', ${tabela.alvo}->>'jornadaId'))`,
    ),
    uniqueIndex("certificados_codigo_selo_unico").on(tabela.codigoSelo),
    index("certificados_empresa_usuario_idx").on(
      tabela.empresaId,
      tabela.usuarioId,
    ),
    pgPolicy("certificados_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: porTitular(tabela.empresaId, tabela.usuarioId),
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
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
      using: porTitular(tabela.empresaId, tabela.usuarioId),
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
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
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    pergunta: text("pergunta").notNull(),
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
      using: porTitular(tabela.empresaId, tabela.usuarioId),
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
    }),
  ],
);

/** Só contém o que o titular divulga ao compartilhar o código imprevisível. */
export const selosPublicos = pgTable.withRLS(
  "selos_publicos",
  {
    codigoSelo: text("codigo_selo").primaryKey(),
    empresaId: colunaEmpresa(),
    usuarioId: colunaUsuario(),
    tipo: text("tipo").notNull().$type<SeloPublico["tipo"]>(),
    titulo: text("titulo").notNull(),
    pessoa: text("pessoa").notNull(),
    emitidoEm: colunaData("emitido_em").notNull(),
  },
  (tabela) => [
    pgPolicy("selos_publicos_emissao_do_titular", {
      for: "insert",
      to: papelAplicacao,
      withCheck: porTitular(tabela.empresaId, tabela.usuarioId),
    }),
    pgPolicy("selos_publicos_consulta_por_codigo", {
      for: "select",
      to: papelAplicacao,
      using: sql`${tabela.codigoSelo} = current_setting('app.codigo_selo', true)`,
    }),
  ],
);

export type MatriculaBanco = typeof matriculas.$inferSelect;
export type ProgressoAulaBanco = typeof progressoAulas.$inferSelect;
export type ConclusaoBanco = typeof conclusoes.$inferSelect;
export type CertificadoBanco = typeof certificados.$inferSelect;
export type MetaSemanalBanco = typeof metasSemanais.$inferSelect;
export type ReflexaoBanco = typeof reflexoes.$inferSelect;
