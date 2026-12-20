import type { EmpresaId, PacoteContratado } from "@mind/contrato";
import { sql, type SQL } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  text,
} from "drizzle-orm/pg-core";

// Papel criado e provisionado pelo servidor base.
const aplicacao = pgRole("mind_app").existing();
const plataforma = sql`current_setting('app.empresas_plataforma', true) = 'true'`;

const politicas = (nome: string, colunaEmpresa: SQL) => {
  const propria = sql`${colunaEmpresa} = current_setting('app.empresa_id', true)`;
  return {
    leitura: pgPolicy(`${nome}_leitura`, {
      for: "select",
      to: aplicacao,
      using: propria,
    }),
    leituraPlataforma: pgPolicy(`${nome}_leitura_plataforma`, {
      for: "select",
      to: aplicacao,
      using: plataforma,
    }),
    criacao: pgPolicy(`${nome}_criacao`, {
      for: "insert",
      to: aplicacao,
      withCheck: sql`${propria} and ${plataforma}`,
    }),
    atualizacao: pgPolicy(`${nome}_atualizacao`, {
      for: "update",
      to: aplicacao,
      using: sql`${propria} and ${plataforma}`,
      withCheck: sql`${propria} and ${plataforma}`,
    }),
  };
};

export const empresas = pgTable.withRLS(
  "empresas",
  {
    empresaId: text("empresa_id").$type<EmpresaId>().primaryKey(),
    nome: text("nome").notNull(),
  },
  (t) => {
    const p = politicas("empresas", sql`${t.empresaId}`);
    return [p.leitura, p.leituraPlataforma, p.criacao];
  },
);

export const pacotesContratados = pgTable.withRLS(
  "empresas_pacotes_contratados",
  {
    empresaId: text("empresa_id")
      .$type<EmpresaId>()
      .primaryKey()
      .references(() => empresas.empresaId),
    jornadas: jsonb("jornadas").$type<PacoteContratado["jornadas"]>().notNull(),
    cursos: jsonb("cursos").$type<PacoteContratado["cursos"]>().notNull(),
  },
  (t) => {
    const p = politicas("empresas_pacotes", sql`${t.empresaId}`);
    return [p.leitura, p.leituraPlataforma, p.criacao, p.atualizacao];
  },
);

export const politicasRetencao = pgTable.withRLS(
  "empresas_politicas_retencao",
  {
    empresaId: text("empresa_id")
      .$type<EmpresaId>()
      .primaryKey()
      .references(() => empresas.empresaId),
    conversasTutorDias: integer("conversas_tutor_dias").notNull(),
  },
  (t) => {
    const p = politicas("empresas_retencao", sql`${t.empresaId}`);
    return [
      p.leitura,
      p.leituraPlataforma,
      p.criacao,
      p.atualizacao,
      check(
        "empresas_retencao_prazo_positivo",
        sql`${t.conversasTutorDias} > 0`,
      ),
    ];
  },
);
