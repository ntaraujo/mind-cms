import type {
  AulaId,
  CertificadoId,
  CursoId,
  EmpresaId,
  JornadaId,
  MatriculaId,
  ReflexaoId,
  TrechoAssistido,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

const titular = (empresa: AnyPgColumn, usuario: AnyPgColumn) =>
  sql`${empresa} = current_setting('app.empresa_id', true) and ${usuario} = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa'`;
const alvoAdmin = (empresa: AnyPgColumn, usuario: AnyPgColumn) =>
  sql`${empresa} = current_setting('app.empresa_id', true) and current_setting('app.escopo', true) = concat('progresso-admin:', ${usuario})`;
const alvoPresenca = (empresa: AnyPgColumn, usuario: AnyPgColumn) =>
  sql`${empresa} = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', ${usuario})`;
const politicasPresenca = (
  nome: string,
  empresa: AnyPgColumn,
  usuario: AnyPgColumn,
) => [
  pgPolicy(`${nome}_presenca_leitura`, {
    for: "select",
    to: papelAplicacao,
    using: alvoPresenca(empresa, usuario),
  }),
  pgPolicy(`${nome}_presenca_insercao`, {
    for: "insert",
    to: papelAplicacao,
    withCheck: alvoPresenca(empresa, usuario),
  }),
  pgPolicy(`${nome}_presenca_atualizacao`, {
    for: "update",
    to: papelAplicacao,
    using: alvoPresenca(empresa, usuario),
    withCheck: alvoPresenca(empresa, usuario),
  }),
];
const empresa = () => text("empresa_id").$type<EmpresaId>().notNull();
const usuario = () => text("usuario_id").$type<UsuarioId>().notNull();
const data = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "date" });

export const matriculas = pgTable.withRLS(
  "progresso_matriculas",
  {
    id: text("id").$type<MatriculaId>().primaryKey(),
    empresaId: empresa(),
    usuarioId: usuario(),
    cursoId: text("curso_id").$type<CursoId>().notNull(),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    criadaEm: data("criada_em").notNull(),
    concluidaEm: data("concluida_em"),
  },
  (t) => [
    uniqueIndex("progresso_matricula_titular_curso").on(
      t.empresaId,
      t.usuarioId,
      t.cursoId,
    ),
    pgPolicy("progresso_matriculas_titular", {
      for: "all",
      to: papelAplicacao,
      using: titular(t.empresaId, t.usuarioId),
      withCheck: titular(t.empresaId, t.usuarioId),
    }),
    pgPolicy("progresso_matriculas_admin", {
      for: "select",
      to: papelAplicacao,
      using: alvoAdmin(t.empresaId, t.usuarioId),
    }),
    pgPolicy("progresso_matriculas_recomendacao", {
      for: "select",
      to: papelAplicacao,
      using: sql`${t.empresaId} = current_setting('app.empresa_id', true) and current_setting('app.escopo', true) = concat('progresso-recomendacao:', ${t.usuarioId})`,
    }),
    ...politicasPresenca("progresso_matriculas", t.empresaId, t.usuarioId),
  ],
);

export const aulas = pgTable.withRLS(
  "progresso_aulas",
  {
    empresaId: empresa(),
    usuarioId: usuario(),
    aulaId: text("aula_id").$type<AulaId>().notNull(),
    cursoId: text("curso_id").$type<CursoId>().notNull(),
    matriculaId: text("matricula_id")
      .$type<MatriculaId>()
      .notNull()
      .references(() => matriculas.id),
    situacao: text("situacao").$type<"em_andamento" | "concluida">().notNull(),
    posicaoSegundos: doublePrecision("posicao_segundos").notNull(),
    trechos: jsonb("trechos").$type<readonly TrechoAssistido[]>().notNull(),
    iniciadaEm: data("iniciada_em").notNull(),
    atualizadaEm: data("atualizada_em").notNull(),
    concluidaEm: data("concluida_em"),
  },
  (t) => [
    uniqueIndex("progresso_aula_titular").on(
      t.empresaId,
      t.usuarioId,
      t.aulaId,
    ),
    index("progresso_aula_matricula").on(t.matriculaId),
    pgPolicy("progresso_aulas_titular", {
      for: "all",
      to: papelAplicacao,
      using: titular(t.empresaId, t.usuarioId),
      withCheck: titular(t.empresaId, t.usuarioId),
    }),
    pgPolicy("progresso_aulas_admin", {
      for: "select",
      to: papelAplicacao,
      using: alvoAdmin(t.empresaId, t.usuarioId),
    }),
    ...politicasPresenca("progresso_aulas", t.empresaId, t.usuarioId),
  ],
);

export const certificados = pgTable.withRLS(
  "progresso_certificados",
  {
    id: text("id").$type<CertificadoId>().primaryKey(),
    empresaId: empresa(),
    usuarioId: usuario(),
    tipo: text("tipo").$type<"curso" | "jornada">().notNull(),
    cursoId: text("curso_id").$type<CursoId>(),
    jornadaId: text("jornada_id").$type<JornadaId>(),
    codigoSelo: text("codigo_selo").notNull(),
    titulo: text("titulo").notNull(),
    pessoa: text("pessoa").notNull(),
    emitidoEm: data("emitido_em").notNull(),
  },
  (t) => [
    uniqueIndex("progresso_certificado_selo").on(t.codigoSelo),
    uniqueIndex("progresso_certificado_curso").on(
      t.empresaId,
      t.usuarioId,
      t.cursoId,
    ),
    uniqueIndex("progresso_certificado_jornada").on(
      t.empresaId,
      t.usuarioId,
      t.jornadaId,
    ),
    pgPolicy("progresso_certificados_titular", {
      for: "all",
      to: papelAplicacao,
      using: titular(t.empresaId, t.usuarioId),
      withCheck: titular(t.empresaId, t.usuarioId),
    }),
    pgPolicy("progresso_certificados_selo", {
      for: "select",
      to: papelAplicacao,
      using: sql`${t.codigoSelo} = current_setting('app.codigo_selo', true)`,
    }),
    ...politicasPresenca("progresso_certificados", t.empresaId, t.usuarioId),
  ],
);

export const metas = pgTable.withRLS(
  "progresso_metas",
  {
    empresaId: empresa(),
    usuarioId: usuario(),
    aulasPorSemana: integer("aulas_por_semana").notNull(),
    atualizadaEm: data("atualizada_em").notNull(),
  },
  (t) => [
    uniqueIndex("progresso_meta_titular").on(t.empresaId, t.usuarioId),
    pgPolicy("progresso_metas_titular", {
      for: "all",
      to: papelAplicacao,
      using: titular(t.empresaId, t.usuarioId),
      withCheck: titular(t.empresaId, t.usuarioId),
    }),
  ],
);

export const reflexoes = pgTable.withRLS(
  "progresso_reflexoes",
  {
    id: text("id").$type<ReflexaoId>().primaryKey(),
    empresaId: empresa(),
    usuarioId: usuario(),
    aulaId: text("aula_id").$type<AulaId>().notNull(),
    cursoId: text("curso_id").$type<CursoId>().notNull(),
    pergunta: text("pergunta").notNull(),
    texto: text("texto_mascarado").notNull(),
    enviadaEm: data("enviada_em").notNull(),
  },
  (t) => [
    index("progresso_reflexoes_titular").on(t.empresaId, t.usuarioId),
    pgPolicy("progresso_reflexoes_titular", {
      for: "all",
      to: papelAplicacao,
      using: titular(t.empresaId, t.usuarioId),
      withCheck: titular(t.empresaId, t.usuarioId),
    }),
  ],
);
