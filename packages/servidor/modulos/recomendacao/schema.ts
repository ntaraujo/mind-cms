import type {
  EmpresaId,
  EventoDominioId,
  PerfilAluno,
  RegraRecomendacao,
  SinalRecebidoPayload,
  RecomendacaoCalculada,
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
const isolamento = (nome: string, coluna: SQLWrapper) => {
  const criterio = sql`${coluna} = nullif(current_setting('app.empresa_id', true), '')`;
  return pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: criterio,
    withCheck: criterio,
  });
};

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
    isolamento("recomendacao_sinais_empresa", tabela.empresaId),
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
    isolamento("recomendacao_regras_empresa", tabela.empresaId),
    index("recomendacao_regras_ordem_idx").on(tabela.empresaId, tabela.ordem),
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
    isolamento("recomendacao_perfis_empresa", tabela.empresaId),
  ],
);

export const recomendacoesCalculadas = pgTable.withRLS(
  "recomendacao_calculadas",
  {
    empresaId: empresa(),
    usuarioId: usuario(),
    calculadaEm: data("calculada_em").notNull(),
    decisao: jsonb("decisao").$type<RecomendacaoCalculada>(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.empresaId, tabela.usuarioId] }),
    isolamento("recomendacao_calculadas_empresa", tabela.empresaId),
  ],
);

export const recomendacaoRecebimentos = pgTable.withRLS(
  "recomendacao_recebimentos",
  {
    eventoId: text("evento_id").notNull().$type<EventoDominioId>(),
    empresaId: empresa(),
    usuarioId: usuario(),
    saidaId: text("saida_id").$type<EventoDominioId>(),
  },
  (tabela) => [
    primaryKey({
      columns: [tabela.eventoId, tabela.empresaId, tabela.usuarioId],
    }),
    isolamento("recomendacao_recebimentos_empresa", tabela.empresaId),
  ],
);
