import type {
  AtorServico,
  EventoDominioId,
  RegistroAuditoria,
  CategoriaDadoPessoal,
  ConsentimentoId,
  DecisaoConsentimento,
  EmpresaId,
  EstadoPedidoTitular,
  FinalidadeConsentimento,
  OrigemAuditoria,
  PedidoTitularId,
  RegistroAuditoriaId,
  TipoPedidoTitular,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  check,
  integer,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

const isolarEmpresa = (
  nome: string,
  empresaId: ReturnType<typeof sql.identifier>,
) => {
  const criterio = sql`${empresaId} = current_setting('app.empresa_id', true)`;
  return pgPolicy(nome, {
    for: "all",
    to: papelAplicacao,
    using: criterio,
    withCheck: criterio,
  });
};

export const consentimentos = pgTable.withRLS(
  "privacidade_consentimentos",
  {
    id: text("id").primaryKey().$type<ConsentimentoId>(),
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").notNull().$type<UsuarioId>(),
    finalidade: text("finalidade").notNull().$type<FinalidadeConsentimento>(),
    decisao: text("decisao").notNull().$type<DecisaoConsentimento>(),
    ordem: integer("ordem").notNull(),
    registradoEm: timestamp("registrado_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
  },
  (tabela) => [
    isolarEmpresa(
      "privacidade_consentimentos_empresa",
      sql.identifier(tabela.empresaId.name),
    ),
    uniqueIndex("privacidade_consentimentos_ordem").on(
      tabela.empresaId,
      tabela.usuarioId,
      tabela.finalidade,
      tabela.ordem,
    ),
  ],
);

export const pedidosTitular = pgTable.withRLS(
  "privacidade_pedidos_titular",
  {
    id: text("id").primaryKey().$type<PedidoTitularId>(),
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").$type<UsuarioId>(),
    tipo: text("tipo").notNull().$type<TipoPedidoTitular>(),
    estado: text("estado").notNull().$type<EstadoPedidoTitular>(),
    criadoEm: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    prazoEm: timestamp("prazo_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    atendidoEm: timestamp("atendido_em", { withTimezone: true, mode: "date" }),
    atendidoPor: text("atendido_por").$type<UsuarioId>(),
    tentativaAprovacao: text("tentativa_aprovacao"),
    aprovacaoExpiraEm: timestamp("aprovacao_expira_em", {
      withTimezone: true,
      mode: "date",
    }),
    aprovadoPor: text("aprovado_por").$type<UsuarioId>(),
    remocaoConfirmadaEm: timestamp("remocao_confirmada_em", {
      withTimezone: true,
      mode: "date",
    }),
  },
  (tabela) => [
    check(
      "privacidade_pedido_recibo_anonimo",
      sql`(${tabela.usuarioId} IS NOT NULL AND ${tabela.remocaoConfirmadaEm} IS NULL)
        OR (${tabela.tipo} = 'exclusao' AND ${tabela.usuarioId} IS NULL AND ${tabela.remocaoConfirmadaEm} IS NOT NULL)`,
    ),
    isolarEmpresa(
      "privacidade_pedidos_titular_empresa",
      sql.identifier(tabela.empresaId.name),
    ),
  ],
);

export const registrosAuditoria = pgTable.withRLS(
  "privacidade_auditoria",
  {
    id: text("id").primaryKey().$type<RegistroAuditoriaId>(),
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").$type<UsuarioId>(),
    acao: text("acao").notNull().$type<RegistroAuditoria["acao"]>(),
    recurso: text("recurso").notNull(),
    origem: text("origem").notNull().$type<OrigemAuditoria>(),
    servico: text("servico").$type<AtorServico>(),
    fatoId: text("fato_id").$type<EventoDominioId>(),
    ocorridoEm: timestamp("ocorrido_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
  },
  (tabela) => [
    isolarEmpresa(
      "privacidade_auditoria_empresa",
      sql.identifier(tabela.empresaId.name),
    ),
  ],
);

export const contagensMascaramento = pgTable.withRLS(
  "privacidade_contagens_mascaramento",
  {
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    categoria: text("categoria").notNull().$type<CategoriaDadoPessoal>(),
    quantidade: integer("quantidade").notNull(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.empresaId, tabela.categoria] }),
    isolarEmpresa(
      "privacidade_contagens_mascaramento_empresa",
      sql.identifier(tabela.empresaId.name),
    ),
  ],
);

export const marcadoresExclusao = pgTable.withRLS(
  "privacidade_marcadores_exclusao",
  {
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    usuarioId: text("usuario_id").notNull().$type<UsuarioId>(),
    removidoEm: timestamp("removido_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    expurgarEm: timestamp("expurgar_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.empresaId, tabela.usuarioId] }),
    isolarEmpresa(
      "privacidade_marcadores_exclusao_empresa",
      sql.identifier(tabela.empresaId.name),
    ),
  ],
);
