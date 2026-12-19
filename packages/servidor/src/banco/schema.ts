import type { EmpresaId, EventoDominio, EventoDominioId } from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "./papel";

export { papelAplicacao } from "./papel";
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
export * from "../../modulos/metricas/schema";
export * from "../../modulos/progresso/banco";
export * from "../../modulos/privacidade/schema";
export * from "../../modulos/tutor/schema";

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
export * from "../../modulos/conteudo/schema";

export {
  empresas,
  pacotesContratados,
  politicasRetencao,
} from "../../modulos/empresas/schema";
