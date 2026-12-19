import type {
  ArquivoMidiaId,
  EmpresaId,
  EscopoMidia,
  TipoMidia,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  integer,
  pgPolicy,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/schema";

export const arquivosMidia = pgTable.withRLS(
  "arquivos_midia",
  {
    id: text("id").primaryKey().$type<ArquivoMidiaId>(),
    chaveR2: text("chave_r2").notNull().unique(),
    tipo: text("tipo").notNull().$type<TipoMidia>(),
    tamanhoBytes: bigint("tamanho_bytes", { mode: "number" }).notNull(),
    etag: text("etag").notNull(),
    duracaoSegundos: integer("duracao_segundos"),
    escopo: text("escopo").$type<EscopoMidia>().notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>(),
    criadoEm: timestamp("criado_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
  },
  (tabela) => [
    check(
      "arquivos_midia_escopo_proprietario",
      sql`(${tabela.escopo} = 'catalogo' and ${tabela.empresaId} is null) or (${tabela.escopo} = 'privada' and ${tabela.empresaId} is not null)`,
    ),
    pgPolicy("arquivos_midia_leitura", {
      for: "select",
      to: papelAplicacao,
      using: sql`nullif(current_setting('app.usuario_id', true), '') is not null and
        (${tabela.escopo} = 'catalogo' or ${tabela.empresaId} = current_setting('app.empresa_id', true))`,
    }),
    pgPolicy("arquivos_midia_insercao", {
      for: "insert",
      to: papelAplicacao,
      withCheck: sql`nullif(current_setting('app.usuario_id', true), '') is not null and
        ((${tabela.escopo} = 'catalogo' and current_setting('app.midia_plataforma', true) = 'sim') or
          (${tabela.escopo} = 'privada' and ${tabela.empresaId} = current_setting('app.empresa_id', true)))`,
    }),
  ],
);
