import type { EmpresaId, EventoDominio, EventoDominioId } from "@mind/contrato";
import { isNotNull, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "./papel";

export { papelAplicacao };
export { sobrescritasConfiguracao } from "../../modulos/configuracao/banco";
export * from "../../modulos/privacidade/schema";
export * from "../../modulos/metricas/schema";
export * from "../../modulos/recomendacao/schema";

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
  },
  (tabela) => [
    check(
      "eventos_saida_global_so_configuracao",
      sql`${tabela.empresaId} is not null or ${tabela.tipo} = 'configuracao.alterada'`,
    ),
    pgPolicy("eventos_saida_global_configuracao", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} is null and ${tabela.tipo} = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global'`,
      withCheck: sql`${tabela.empresaId} is null and ${tabela.tipo} = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global'`,
    }),
    pgPolicy("eventos_saida_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} = nullif(current_setting('app.empresa_id', true), '')`,
      withCheck: sql`${tabela.empresaId} = nullif(current_setting('app.empresa_id', true), '')`,
    }),
  ],
);

export const eventosRecebidos = pgTable.withRLS(
  "eventos_recebidos",
  {
    id: text("id").notNull().$type<EventoDominioId>(),
    escopo: text("escopo").notNull(),
    tipo: text("tipo").notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>(),
    recebidoEm: timestamp("recebido_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
    saidaId: text("saida_id")
      .$type<EventoDominioId>()
      .references(() => eventosSaida.id),
    publicadoEm: timestamp("publicado_em", {
      withTimezone: true,
      mode: "string",
    }),
    prazoPublicacaoEm: timestamp("prazo_publicacao_em", {
      withTimezone: true,
      mode: "string",
    }),
    falhaPublicacao: jsonb("falha_publicacao").$type<{
      motivo: "transporte" | "evento_invalido" | "prazo";
      em: string;
    }>(),
    empresasDoRecalculo: text("empresas_do_recalculo")
      .$type<EmpresaId>()
      .array(),
  },
  (tabela) => [
    primaryKey({ columns: [tabela.id, tabela.escopo] }),
    index("eventos_recebidos_saida_empresa_escopo_idx")
      .on(tabela.empresaId, tabela.escopo)
      .where(isNotNull(tabela.saidaId)),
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
