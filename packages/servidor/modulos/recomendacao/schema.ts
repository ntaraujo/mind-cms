import type {
  EmpresaId,
  EventoDominioId,
  PerfilAluno,
  RecomendacaoCalculada,
  RegraRecomendacao,
  SinalRecebidoPayload,
  UsuarioId,
} from "@mind/contrato";
import { sql, type SQLWrapper } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

const data = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "string" });
const empresa = () => text("empresa_id").notNull().$type<EmpresaId>();
const usuario = () => text("usuario_id").notNull().$type<UsuarioId>();

const isoladaPorEmpresa = (nome: string, coluna: SQLWrapper) =>
  pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: sql`${coluna} = nullif(current_setting('app.empresa_id', true), '')`,
    withCheck: sql`${coluna} = nullif(current_setting('app.empresa_id', true), '')`,
  });

export const recomendacaoSinais = pgTable.withRLS(
  "recomendacao_sinais",
  {
    id: text("id").primaryKey().$type<EventoDominioId>(),
    empresaId: empresa(),
    usuarioId: usuario(),
    ocorridoEm: data("ocorrido_em").notNull(),
    validoAte: data("valido_ate"),
    payload: jsonb("payload").notNull().$type<SinalRecebidoPayload>(),
  },
  (tabela) => [
    isoladaPorEmpresa("recomendacao_sinais_empresa", tabela.empresaId),
    index("recomendacao_sinais_usuario_validade_idx").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.validoAte,
    ),
  ],
);

export const recomendacaoRegras = pgTable.withRLS(
  "recomendacao_regras",
  {
    empresaId: empresa(),
    id: text("id").notNull(),
    ordem: integer("ordem").notNull(),
    regra: jsonb("regra").notNull().$type<RegraRecomendacao>(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.empresaId, tabela.id] }),
    isoladaPorEmpresa("recomendacao_regras_empresa", tabela.empresaId),
    index("recomendacao_regras_ordem_idx").on(tabela.empresaId, tabela.ordem),
  ],
);

export const recomendacoesCalculadas = pgTable.withRLS(
  "recomendacao_calculadas",
  {
    empresaId: empresa(),
    usuarioId: usuario(),
    calculadaEm: data("calculada_em").notNull(),
    invalidadaEm: data("invalidada_em"),
    decisao: jsonb("decisao").notNull().$type<RecomendacaoCalculada>(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.empresaId, tabela.usuarioId] }),
    isoladaPorEmpresa("recomendacao_calculadas_empresa", tabela.empresaId),
  ],
);

export const recomendacaoPerfis = pgTable.withRLS(
  "recomendacao_perfis",
  {
    empresaId: empresa(),
    usuarioId: usuario(),
    respondidoEm: data("respondido_em").notNull(),
    perfil: jsonb("perfil").notNull().$type<PerfilAluno>(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.empresaId, tabela.usuarioId] }),
    isoladaPorEmpresa("recomendacao_perfis_empresa", tabela.empresaId),
  ],
);
