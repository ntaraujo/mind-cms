import type { EmpresaId, EventoDominio, EventoDominioId } from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "./papel";

export { papelAplicacao };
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
    recebimentoOrigemId: text("recebimento_origem_id")
      .$type<EventoDominioId>()
      .references(() => eventosRecebidos.id),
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
    id: text("id").primaryKey().$type<EventoDominioId>(),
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
