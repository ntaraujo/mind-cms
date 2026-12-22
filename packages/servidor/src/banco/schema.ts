import type {
  AcaoDeDominio,
  ConversaTutorId,
  EmpresaId,
  EventoDominio,
  EventoDominioId,
  ReferenciaCoordenacao,
  UsuarioId,
} from "@mind/contrato";
import { sql, type SQLWrapper } from "drizzle-orm";
import {
  check,
  foreignKey,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { emissorVinculo, leitorVinculo, papelAplicacao } from "./papel";

export { emissorVinculo, leitorVinculo, papelAplicacao };
export { sobrescritasConfiguracao } from "../../modulos/configuracao/banco";
export * from "../../modulos/privacidade/schema";
export * from "../../modulos/metricas/schema";
export {
  contaIdentidade,
  chaveIdentidade,
  empresaIdentidade,
  conviteIdentidade,
  membroIdentidade,
  sessaoIdentidade,
  usuarioIdentidade,
  verificacaoIdentidade,
} from "../../modulos/identidade/schema";

const isolamentoEvento = (
  nome: string,
  tabela: { empresaId: SQLWrapper; tipo: SQLWrapper },
) => [
  check(
    `${nome}_global_so_configuracao`,
    sql`${tabela.empresaId} is not null or ${tabela.tipo} = 'configuracao.alterada'`,
  ),
  pgPolicy(`${nome}_global_configuracao`, {
    for: "all",
    to: papelAplicacao,
    using: sql`${tabela.empresaId} is null and ${tabela.tipo} = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global'`,
    withCheck: sql`${tabela.empresaId} is null and ${tabela.tipo} = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global'`,
  }),
  pgPolicy(`${nome}_por_empresa`, {
    for: "all",
    to: papelAplicacao,
    using: sql`${tabela.empresaId} = nullif(current_setting('app.empresa_id', true), '')`,
    withCheck: sql`${tabela.empresaId} = nullif(current_setting('app.empresa_id', true), '')`,
  }),
];

export const coordenacoes = pgTable.withRLS(
  "coordenacoes",
  {
    geracao: text("geracao").primaryKey(),
    tipo: text("tipo").notNull().$type<ReferenciaCoordenacao["tipo"]>(),
    empresaId: text("empresa_id").$type<EmpresaId>(),
    executarEm: timestamp("executar_em", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    eventoId: text("evento_id").$type<EventoDominioId>(),
    acao: jsonb("acao").$type<AcaoDeDominio>(),
    conversaId: text("conversa_id").$type<ConversaTutorId>(),
    usuarioId: text("usuario_id").$type<UsuarioId>(),
    estado: text("estado", {
      enum: ["armada", "concluida", "cancelada", "falhou", "prazo"],
    }).notNull(),
    limiteEm: timestamp("limite_em", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
  },
  (tabela) => isolamentoEvento("coordenacoes", tabela),
);

export const eventosSaida = pgTable.withRLS(
  "eventos_saida",
  {
    id: text("id").primaryKey().$type<EventoDominioId>(),
    tipo: text("tipo").notNull(),
    versao: integer("versao").notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>(),
    ocorridoEm: timestamp("ocorrido_em", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    payload: jsonb("payload").$type<EventoDominio["payload"]>().notNull(),
    recebimentoOrigemId: text("recebimento_origem_id").$type<EventoDominioId>(),
    recebimentoOrigemConsumidor: text(
      "recebimento_origem_consumidor",
    ).$type<ConsumidorRecebimento>(),
    tentativaPublicacaoId: text("tentativa_publicacao_id").notNull(),
    tentativaPublicacaoCriadaEm: timestamp("tentativa_publicacao_criada_em", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    tentativaPublicacaoExpiraEm: timestamp("tentativa_publicacao_expira_em", {
      withTimezone: true,
      mode: "string",
    }),
    desfechoPublicacao: text("desfecho_publicacao", {
      enum: ["aceita", "falhou", "prazo"],
    }),
    registradoEm: timestamp("registrado_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
  },
  (tabela) => [
    foreignKey({
      columns: [tabela.recebimentoOrigemId, tabela.recebimentoOrigemConsumidor],
      foreignColumns: [eventosRecebidos.id, eventosRecebidos.consumidor],
    }),
    ...isolamentoEvento("eventos_saida", tabela),
    pgPolicy("saida_vinculo", {
      for: "select",
      to: leitorVinculo,
      using: sql`${tabela.id} = current_setting('app.vinculo_evento', true) and ${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
  ],
);

export type ConsumidorRecebimento =
  import("@mind/contrato").ConsumidorRecebimento;

export const obrigacoesEvento = pgTable.withRLS(
  "obrigacoes_evento",
  {
    eventoId: text("evento_id")
      .notNull()
      .$type<EventoDominioId>()
      .references(() => eventosSaida.id),
    consumidor: text("consumidor").notNull().$type<ConsumidorRecebimento>(),
    provaVinculo: text("prova_vinculo"),
    tipo: text("tipo").notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>(),
    estado: text("estado", {
      enum: ["pendente", "confirmada", "esgotada"],
    }).notNull(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.eventoId, tabela.consumidor] }),
    ...isolamentoEvento("obrigacoes_evento", tabela),
    pgPolicy("obrigacao_sem_prova_na_criacao", {
      as: "restrictive",
      for: "insert",
      to: papelAplicacao,
      withCheck: sql`${tabela.provaVinculo} is null`,
    }),
    pgPolicy("obrigacao_transicao_unica", {
      as: "restrictive",
      for: "update",
      to: papelAplicacao,
      using: sql`${tabela.estado} = 'pendente'`,
      withCheck: sql`${tabela.estado} in ('confirmada', 'esgotada')`,
    }),
    pgPolicy("obrigacao_emitir_vinculo", {
      for: "all",
      to: emissorVinculo,
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true) and ${tabela.eventoId} = current_setting('app.vinculo_evento', true) and ${tabela.consumidor} = current_setting('app.vinculo_consumidor', true) and ${tabela.estado} = 'pendente'`,
    }),
    pgPolicy("obrigacao_ler_vinculo", {
      for: "select",
      to: leitorVinculo,
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true) and ${tabela.eventoId} = current_setting('app.vinculo_evento', true) and ${tabela.consumidor} = current_setting('app.vinculo_consumidor', true)`,
    }),
  ],
);

export const eventosRecebidos = pgTable.withRLS(
  "eventos_recebidos",
  {
    id: text("id").notNull().$type<EventoDominioId>(),
    consumidor: text("consumidor").notNull().$type<ConsumidorRecebimento>(),
    tipo: text("tipo").notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>(),
    recebidoEm: timestamp("recebido_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.id, tabela.consumidor] }),
    pgPolicy("recibo_ler_vinculo", {
      for: "select",
      to: leitorVinculo,
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true) and ${tabela.id} = current_setting('app.vinculo_evento', true) and ${tabela.consumidor} = current_setting('app.vinculo_consumidor', true)`,
    }),
    check(
      "eventos_recebidos_global_so_configuracao",
      sql`${tabela.empresaId} is not null or ${tabela.tipo} = 'configuracao.alterada'`,
    ),
    pgPolicy("eventos_recebidos_global_configuracao", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} is null and ${tabela.tipo} = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global'`,
      withCheck: sql`${tabela.empresaId} is null and ${tabela.tipo} = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global'`,
    }),
    pgPolicy("eventos_recebidos_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} = nullif(current_setting('app.empresa_id', true), '')`,
      withCheck: sql`${tabela.empresaId} = nullif(current_setting('app.empresa_id', true), '')`,
    }),
  ],
);
export * from "../../modulos/conteudo/schema";

export {
  empresas,
  pacotesContratados,
  politicasRetencao,
} from "../../modulos/empresas/schema";
