import type {
  AulaId,
  CursoId,
  DadosAula,
  DadosCurso,
  DadosDocumentoApoio,
  DadosJornada,
  DocumentoApoioId,
  JornadaId,
  ModuloId,
  VersaoConteudoId,
} from "@mind/contrato";
import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  text,
} from "drizzle-orm/pg-core";

// Papel provisionado pela migration do servidor base.
const aplicacao = pgRole("mind_app").existing();
const plataforma = sql`current_setting('app.conteudo_plataforma', true) = 'true'`;
const autenticado = sql`nullif(current_setting('app.empresa_id', true), '') is not null`;

const politicas = (nome: string, leitura: SQL) => [
  pgPolicy(`${nome}_plataforma`, {
    for: "all",
    to: aplicacao,
    using: sql`${autenticado} and ${plataforma}`,
    withCheck: sql`${autenticado} and ${plataforma}`,
  }),
  pgPolicy(`${nome}_leitura`, {
    for: "select",
    to: aplicacao,
    using: sql`${autenticado} and (${leitura})`,
  }),
];
const cursoNoPacote = (curso: SQL, jornada: SQL) => sql`
  nullif(current_setting('app.conteudo_cursos', true), '')::jsonb ? ${curso}
  or nullif(current_setting('app.conteudo_jornadas', true), '')::jsonb ? ${jornada}
`;

export const jornadasConteudo = pgTable.withRLS(
  "conteudo_jornadas",
  {
    id: text("id").$type<JornadaId>().primaryKey(),
    dados: jsonb("dados").$type<DadosJornada>().notNull(),
  },
  (t) =>
    politicas(
      "conteudo_jornadas",
      sql`
    exists (select 1 from conteudo_cursos_publicados c where c.jornada_id = ${t.id})
  `,
    ),
);

export const cursosConteudo = pgTable.withRLS(
  "conteudo_cursos",
  {
    id: text("id").$type<CursoId>().primaryKey(),
    jornadaId: text("jornada_id")
      .$type<JornadaId>()
      .notNull()
      .references(() => jornadasConteudo.id, { onDelete: "cascade" }),
    dados: jsonb("dados").$type<DadosCurso>().notNull(),
  },
  (t) => [index().on(t.jornadaId), ...politicas("conteudo_cursos", sql`false`)],
);

export const cursosPublicados = pgTable.withRLS(
  "conteudo_cursos_publicados",
  {
    id: text("id")
      .$type<CursoId>()
      .primaryKey()
      .references(() => cursosConteudo.id, { onDelete: "cascade" }),
    jornadaId: text("jornada_id")
      .$type<JornadaId>()
      .notNull()
      .references(() => jornadasConteudo.id, { onDelete: "cascade" }),
    dados: jsonb("dados").$type<DadosCurso>().notNull(),
  },
  (t) => [
    index().on(t.jornadaId),
    ...politicas(
      "conteudo_cursos_publicados",
      cursoNoPacote(sql`${t.id}`, sql`${t.jornadaId}`),
    ),
  ],
);

export const modulosConteudo = pgTable.withRLS(
  "conteudo_modulos",
  {
    id: text("id").$type<ModuloId>().primaryKey(),
    cursoId: text("curso_id")
      .$type<CursoId>()
      .notNull()
      .references(() => cursosConteudo.id, { onDelete: "cascade" }),
    titulo: text("titulo").notNull(),
    rascunhoAtivo: boolean("rascunho_ativo").notNull().default(true),
    posicao: integer("posicao").notNull(),
  },
  (t) => [
    index().on(t.cursoId, t.posicao),
    ...politicas("conteudo_modulos", sql`false`),
  ],
);

export const modulosPublicados = pgTable.withRLS(
  "conteudo_modulos_publicados",
  {
    id: text("id").$type<ModuloId>().primaryKey(),
    cursoId: text("curso_id")
      .$type<CursoId>()
      .notNull()
      .references(() => cursosPublicados.id, { onDelete: "cascade" }),
    titulo: text("titulo").notNull(),
    posicao: integer("posicao").notNull(),
  },
  (t) => [
    index().on(t.cursoId, t.posicao),
    ...politicas(
      "conteudo_modulos_publicados",
      sql`exists (select 1 from conteudo_cursos_publicados c where c.id = ${t.cursoId})`,
    ),
  ],
);

export const aulasConteudo = pgTable.withRLS(
  "conteudo_aulas",
  {
    id: text("id").$type<AulaId>().primaryKey(),
    moduloId: text("modulo_id")
      .$type<ModuloId>()
      .notNull()
      .references(() => modulosConteudo.id, { onDelete: "cascade" }),
    posicao: integer("posicao").notNull(),
    rascunhoAtivo: boolean("rascunho_ativo").notNull().default(true),
    posicaoPublicada: integer("posicao_publicada"),
    versaoPublicadaId: text("versao_publicada_id").$type<VersaoConteudoId>(),
  },
  (t) => [
    index().on(t.moduloId, t.posicao),
    ...politicas(
      "conteudo_aulas",
      sql`
      ${t.versaoPublicadaId} is not null and ${t.posicaoPublicada} is not null and
      exists (select 1 from conteudo_modulos_publicados m where m.id = ${t.moduloId})
    `,
    ),
  ],
);

export const versoesAula = pgTable.withRLS(
  "conteudo_versoes_aula",
  {
    id: text("id").$type<VersaoConteudoId>().primaryKey(),
    aulaId: text("aula_id")
      .$type<AulaId>()
      .notNull()
      .references(() => aulasConteudo.id, { onDelete: "cascade" }),
    dados: jsonb("dados").$type<DadosAula>().notNull(),
    publicada: boolean("publicada").notNull(),
  },
  (t) => [
    index().on(t.aulaId, t.publicada),
    ...politicas(
      "conteudo_versoes_aula",
      sql`
      ${t.publicada} and exists (select 1 from conteudo_aulas a where a.id = ${t.aulaId})
    `,
    ),
  ],
);

export const documentosConteudo = pgTable.withRLS(
  "conteudo_documentos",
  {
    id: text("id").$type<DocumentoApoioId>().primaryKey(),
    dados: jsonb("dados").$type<DadosDocumentoApoio>().notNull(),
    versaoPublicadaId: text("versao_publicada_id").$type<VersaoConteudoId>(),
  },
  () => politicas("conteudo_documentos", sql`false`),
);

export const versoesDocumento = pgTable.withRLS(
  "conteudo_versoes_documento",
  {
    id: text("id").$type<VersaoConteudoId>().primaryKey(),
    documentoId: text("documento_id")
      .$type<DocumentoApoioId>()
      .notNull()
      .references(() => documentosConteudo.id, { onDelete: "cascade" }),
    dados: jsonb("dados").$type<DadosDocumentoApoio>().notNull(),
  },
  (t) => [
    index().on(t.documentoId),
    ...politicas("conteudo_versoes_documento", sql`false`),
  ],
);
