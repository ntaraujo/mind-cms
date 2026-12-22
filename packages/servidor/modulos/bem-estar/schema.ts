import type {
  CheckinId,
  ConsentimentoId,
  EmpresaId,
  EventoDominioId,
  JornadaId,
  MomentoCheckin,
  QuestionarioBemEstar,
  QuestionarioBemEstarId,
  ReflexaoId,
  ResponderCheckin,
  TemaDesafio,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  foreignKey,
  doublePrecision,
  index,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { papelAplicacao } from "../../src/banco/papel";

export const papelAgregadorBemEstar = pgRole("bem_estar_agregador");

export const bemEstarQuestionarios = pgTable.withRLS(
  "bem_estar_questionarios",
  {
    empresaId: text("empresa_id").$type<EmpresaId>().notNull(),
    id: text("id").$type<QuestionarioBemEstarId>().notNull(),
    questionario: jsonb("questionario").$type<QuestionarioBemEstar>().notNull(),
  },
  (t) => {
    const escopo = sql`${t.empresaId} = current_setting('app.empresa_id', true)`;
    return [
      primaryKey({ columns: [t.empresaId, t.id] }),
      unique("bem_estar_questionario_ativo_empresa").on(t.empresaId),
      pgPolicy("bem_estar_questionario_empresa", {
        for: "select",
        to: papelAplicacao,
        using: escopo,
      }),
      pgPolicy("bem_estar_questionario_agregador", {
        for: "select",
        to: papelAgregadorBemEstar,
        using: escopo,
      }),
    ];
  },
);

export const bemEstarCheckins = pgTable.withRLS(
  "bem_estar_checkins",
  {
    id: text("id").$type<CheckinId>().primaryKey(),
    empresaId: text("empresa_id").$type<EmpresaId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    momento: text("momento").$type<MomentoCheckin>().notNull(),
    jornadaId: text("jornada_id").$type<JornadaId>(),
    questionarioId: text("questionario_id")
      .$type<QuestionarioBemEstarId>()
      .notNull(),
    consentimentoId: text("consentimento_id")
      .$type<ConsentimentoId>()
      .notNull(),
    respondidoEm: timestamp("respondido_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    respostas: jsonb("respostas")
      .$type<ResponderCheckin["respostas"]>()
      .notNull(),
  },
  (t) => {
    const escopo = sql`${t.empresaId} = current_setting('app.empresa_id', true) and ${t.usuarioId} = current_setting('app.usuario_id', true)`;
    return [
      foreignKey({
        columns: [t.empresaId, t.questionarioId],
        foreignColumns: [
          bemEstarQuestionarios.empresaId,
          bemEstarQuestionarios.id,
        ],
      }),
      unique("bem_estar_checkin_unico_momento").on(
        t.empresaId,
        t.usuarioId,
        t.momento,
      ),
      unique("bem_estar_checkin_titular_id").on(t.empresaId, t.usuarioId, t.id),
      index("bem_estar_checkin_titular").on(t.empresaId, t.usuarioId),
      pgPolicy("bem_estar_checkin_titular", {
        for: "all",
        to: papelAplicacao,
        using: escopo,
        withCheck: escopo,
      }),
      pgPolicy("bem_estar_checkin_agregador", {
        for: "select",
        to: papelAgregadorBemEstar,
        using: sql`${t.empresaId} = current_setting('app.empresa_id', true)`,
      }),
    ];
  },
);

export const bemEstarResultados = pgTable.withRLS(
  "bem_estar_resultados",
  {
    checkinId: text("checkin_id").$type<CheckinId>().notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    flow: doublePrecision("flow").notNull(),
    focus: doublePrecision("focus").notNull(),
    mastery: doublePrecision("mastery").notNull(),
  },
  (t) => {
    const escopo = sql`${t.empresaId} = current_setting('app.empresa_id', true) and ${t.usuarioId} = current_setting('app.usuario_id', true)`;
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId, t.checkinId] }),
      foreignKey({
        columns: [t.empresaId, t.usuarioId, t.checkinId],
        foreignColumns: [
          bemEstarCheckins.empresaId,
          bemEstarCheckins.usuarioId,
          bemEstarCheckins.id,
        ],
      }).onDelete("cascade"),
      pgPolicy("bem_estar_resultados_titular", {
        for: "all",
        to: papelAplicacao,
        using: escopo,
        withCheck: escopo,
      }),
      pgPolicy("bem_estar_resultados_agregador", {
        for: "select",
        to: papelAgregadorBemEstar,
        using: sql`${t.empresaId} = current_setting('app.empresa_id', true)`,
      }),
    ];
  },
);

export const bemEstarTemas = pgTable.withRLS(
  "bem_estar_temas",
  {
    reflexaoId: text("reflexao_id").$type<ReflexaoId>().notNull(),
    empresaId: text("empresa_id").$type<EmpresaId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    tema: text("tema").$type<TemaDesafio>().notNull(),
    ocorridoEm: timestamp("ocorrido_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
  },
  (t) => {
    const escopo = sql`${t.empresaId} = current_setting('app.empresa_id', true) and ${t.usuarioId} = current_setting('app.usuario_id', true)`;
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId, t.reflexaoId] }),
      index("bem_estar_temas_periodo").on(
        t.empresaId,
        t.ocorridoEm,
        t.jornadaId,
      ),
      pgPolicy("bem_estar_temas_titular", {
        for: "all",
        to: papelAplicacao,
        using: escopo,
        withCheck: escopo,
      }),
      pgPolicy("bem_estar_temas_agregador", {
        for: "select",
        to: papelAgregadorBemEstar,
        using: sql`${t.empresaId} = current_setting('app.empresa_id', true)`,
      }),
    ];
  },
);

export const bemEstarConclusoes = pgTable.withRLS(
  "bem_estar_conclusoes",
  {
    empresaId: text("empresa_id").$type<EmpresaId>().notNull(),
    usuarioId: text("usuario_id").$type<UsuarioId>().notNull(),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    eventoId: text("evento_id").$type<EventoDominioId>().notNull(),
    concluidaEm: timestamp("concluida_em", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
  },
  (t) => {
    const escopo = sql`${t.empresaId} = current_setting('app.empresa_id', true) and ${t.usuarioId} = current_setting('app.usuario_id', true)`;
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId, t.eventoId] }),
      pgPolicy("bem_estar_conclusao_titular", {
        for: "all",
        to: papelAplicacao,
        using: escopo,
        withCheck: escopo,
      }),
    ];
  },
);
