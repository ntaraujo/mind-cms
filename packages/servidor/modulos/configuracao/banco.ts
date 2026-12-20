import type {
  AlvoConfiguracao,
  ChaveConfiguracao,
  EmpresaId,
  RegistroSobrescrita,
  SobrescritaConfiguracao,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  unique,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

export const sobrescritasConfiguracao = pgTable.withRLS(
  "sobrescritas_configuracao",
  {
    id: text("id").$type<SobrescritaConfiguracao["id"]>().primaryKey(),
    registro: jsonb("registro").$type<RegistroSobrescrita>().notNull(),
    objeto: text("objeto")
      .generatedAlwaysAs(sql`case registro -> 'dado' -> 'valor' -> 'objeto' ->> 'tipo'
      when 'curso' then 'curso:' || (registro -> 'dado' -> 'valor' -> 'objeto' ->> 'cursoId')
      when 'jornada' then 'jornada:' || (registro -> 'dado' -> 'valor' -> 'objeto' ->> 'jornadaId')
      else null end`),
    chave: text("chave")
      .$type<ChaveConfiguracao>()
      .notNull()
      .generatedAlwaysAs(sql`registro -> 'dado' ->> 'chave'`),
    camada: text("camada")
      .$type<AlvoConfiguracao["camada"]>()
      .notNull()
      .generatedAlwaysAs(sql`registro -> 'alvo' ->> 'camada'`),
    empresaId: text("empresa_id")
      .$type<EmpresaId>()
      .generatedAlwaysAs(sql`registro -> 'alvo' ->> 'empresaId'`),
    alvoId: text("alvo_id").generatedAlwaysAs(
      sql`coalesce(registro -> 'alvo' ->> 'turmaId', registro -> 'alvo' ->> 'trilhaId', registro -> 'alvo' ->> 'alunoId')`,
    ),
  },
  (tabela) => {
    const daEmpresa = sql`${tabela.camada} <> 'global' and ${tabela.empresaId} = current_setting('app.empresa_id', true)`;
    const global = sql`${tabela.camada} = 'global' and ${tabela.empresaId} is null`;
    const escopoGlobal = sql`current_setting('app.escopo', true) = 'configuracao-global'`;
    const leituraGlobal = sql`(${global}) and ((${escopoGlobal}) or nullif(current_setting('app.empresa_id', true), '') is not null)`;
    const alteracaoGlobal = sql`(${global}) and (${escopoGlobal})`;
    return [
      unique("sobrescritas_configuracao_alvo_unico")
        .on(
          tabela.chave,
          tabela.camada,
          tabela.empresaId,
          tabela.alvoId,
          tabela.objeto,
        )
        .nullsNotDistinct(),
      index("sobrescritas_configuracao_empresa_chave").on(
        tabela.empresaId,
        tabela.chave,
      ),
      pgPolicy("sobrescritas_configuracao_leitura", {
        for: "select",
        to: papelAplicacao,
        using: sql`(${daEmpresa}) or (${leituraGlobal})`,
      }),
      pgPolicy("sobrescritas_configuracao_alteracao", {
        for: "all",
        to: papelAplicacao,
        using: sql`(${daEmpresa}) or (${alteracaoGlobal})`,
        withCheck: sql`(${daEmpresa}) or (${alteracaoGlobal})`,
      }),
    ];
  },
);
