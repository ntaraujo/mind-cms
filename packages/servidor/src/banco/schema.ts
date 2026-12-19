import type {
  ArquivoMidiaId,
  EmpresaId,
  EventoDominio,
  EventoDominioId,
  TipoMidia,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  integer,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const papelAplicacao = pgRole("mind_app");

export const eventosSaida = pgTable.withRLS(
  "eventos_saida",
  {
    id: text("id").primaryKey().$type<EventoDominioId>(),
    tipo: text("tipo").notNull(),
    versao: integer("versao").notNull(),
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    ocorridoEm: timestamp("ocorrido_em", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    payload: jsonb("payload").$type<EventoDominio["payload"]>().notNull(),
  },
  (tabela) => [
    pgPolicy("eventos_saida_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
  ],
);

export const arquivosMidia = pgTable.withRLS(
  "arquivos_midia",
  {
    id: text("id").primaryKey().$type<ArquivoMidiaId>(),
    chaveR2: text("chave_r2").notNull().unique(),
    tipo: text("tipo").notNull().$type<TipoMidia>(),
    tamanhoBytes: integer("tamanho_bytes").notNull(),
    duracaoSegundos: integer("duracao_segundos"),
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    criadoEm: timestamp("criado_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
  },
  (tabela) => [
    pgPolicy("arquivos_midia_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
  ],
);

export const eventosRecebidos = pgTable.withRLS(
  "eventos_recebidos",
  {
    id: text("id").primaryKey().$type<EventoDominioId>(),
    tipo: text("tipo").notNull(),
    empresaId: text("empresa_id").notNull().$type<EmpresaId>(),
    recebidoEm: timestamp("recebido_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
  },
  (tabela) => [
    pgPolicy("eventos_recebidos_por_empresa", {
      for: "all",
      to: papelAplicacao,
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
  ],
);
