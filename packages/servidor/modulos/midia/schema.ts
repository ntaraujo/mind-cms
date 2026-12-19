import type { ArquivoMidiaId, EmpresaId, TipoMidia } from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  bigint,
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
