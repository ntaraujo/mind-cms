import type {
  CheckinId,
  ConsentimentoId,
  EmpresaId,
  JornadaId,
  MomentoCheckin,
  QuestionarioBemEstar,
  QuestionarioBemEstarId,
  ResponderCheckin,
  ReflexaoId,
  TemaDesafio,
  ResultadoPorPilarBemEstar,
  UsuarioId,
} from "@mind/contrato";
import { sql, type SQLWrapper } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { papelAplicacao } from "../../src/banco/papel";

const empresa = () => text("empresa_id").$type<EmpresaId>().notNull();
const usuario = () => text("usuario_id").$type<UsuarioId>().notNull();
const instante = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "date" }).notNull();
const escopoEmpresa = (coluna: SQLWrapper) =>
  sql`${coluna} = current_setting('app.empresa_id', true)`;
const pessoaOuConsumidor = (coluna: SQLWrapper) =>
  sql`(${coluna} = current_setting('app.usuario_id', true) or current_setting('app.usuario_id', true) = 'sistema')`;

export const bemEstarQuestionarios = pgTable.withRLS(
  "bem_estar_questionarios",
  {
    empresaId: empresa(),
    questionario: jsonb("questionario").$type<QuestionarioBemEstar>().notNull(),
    id: text("id")
      .$type<QuestionarioBemEstarId>()
      .generatedAlwaysAs(sql`questionario ->> 'id'`)
      .notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.id] }),
    unique("bem_estar_questionario_ativo_empresa").on(t.empresaId),
    pgPolicy("bem_estar_questionario_empresa", {
      for: "all",
      to: papelAplicacao,
      using: escopoEmpresa(t.empresaId),
      withCheck: escopoEmpresa(t.empresaId),
    }),
  ],
);

export const bemEstarCheckins = pgTable.withRLS(
  "bem_estar_checkins",
  {
    id: text("id").$type<CheckinId>().primaryKey(),
    empresaId: empresa(),
    usuarioId: usuario(),
    momento: text("momento").$type<MomentoCheckin>().notNull(),
    jornadaId: text("jornada_id").$type<JornadaId>(),
    questionarioId: text("questionario_id")
      .$type<QuestionarioBemEstarId>()
      .notNull(),
    consentimentoId: text("consentimento_id")
      .$type<ConsentimentoId>()
      .notNull(),
    respondidoEm: instante("respondido_em"),
    respostas: jsonb("respostas")
      .$type<ResponderCheckin["respostas"]>()
      .notNull(),
  },
  (t) => {
    const escopo = sql`${escopoEmpresa(t.empresaId)} and ${pessoaOuConsumidor(t.usuarioId)}`;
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
      check(
        "bem_estar_checkin_momento_jornada",
        sql`(${t.momento} = 'inicial' and ${t.jornadaId} is null) or (${t.momento} = 'final' and ${t.jornadaId} is not null)`,
      ),
      pgPolicy("bem_estar_respostas_titular_ou_consumidor", {
        for: "all",
        to: papelAplicacao,
        using: escopo,
        withCheck: escopo,
      }),
    ];
  },
);

export const bemEstarObservacoes = pgTable.withRLS(
  "bem_estar_observacoes",
  {
    id: text("checkin_id")
      .$type<CheckinId>()
      .primaryKey()
      .references(() => bemEstarCheckins.id, { onDelete: "cascade" }),
    empresaId: empresa(),
    usuarioId: usuario(),
    jornadaId: text("jornada_id").$type<JornadaId>(),
    resultados: jsonb("resultados")
      .$type<ResultadoPorPilarBemEstar>()
      .notNull(),
    respondidoEm: instante("respondido_em"),
    momento: text("momento").$type<MomentoCheckin>().notNull(),
  },
  (t) => [
    index("bem_estar_observacao_empresa_periodo").on(
      t.empresaId,
      t.respondidoEm,
    ),
    index("bem_estar_observacao_empresa_jornada_periodo").on(
      t.empresaId,
      t.jornadaId,
      t.respondidoEm,
    ),
    index("bem_estar_observacao_empresa_usuario").on(t.empresaId, t.usuarioId),
    pgPolicy("bem_estar_observacao_empresa", {
      for: "all",
      to: papelAplicacao,
      using: escopoEmpresa(t.empresaId),
      withCheck: escopoEmpresa(t.empresaId),
    }),
  ],
);

export const bemEstarConclusoes = pgTable.withRLS(
  "bem_estar_conclusoes",
  {
    empresaId: empresa(),
    usuarioId: usuario(),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    concluidaEm: instante("concluida_em"),
  },
  (t) => {
    const escopo = sql`${escopoEmpresa(t.empresaId)} and ${pessoaOuConsumidor(t.usuarioId)}`;
    return [
      primaryKey({ columns: [t.empresaId, t.usuarioId] }),
      pgPolicy("bem_estar_conclusao_titular_ou_consumidor", {
        for: "all",
        to: papelAplicacao,
        using: escopo,
        withCheck: escopo,
      }),
    ];
  },
);

/** Proje├º├úo sem palavras da reflex├úo; o titular opaco s├│ conta pessoas distintas. */
export const bemEstarTemas = pgTable.withRLS(
  "bem_estar_temas",
  {
    reflexaoId: text("reflexao_id").$type<ReflexaoId>().primaryKey(),
    empresaId: empresa(),
    usuarioId: usuario(),
    jornadaId: text("jornada_id").$type<JornadaId>().notNull(),
    tema: text("tema").$type<TemaDesafio>().notNull(),
    ocorridoEm: instante("ocorrido_em"),
  },
  (t) => [
    index("bem_estar_tema_empresa_periodo").on(t.empresaId, t.ocorridoEm),
    index("bem_estar_tema_empresa_jornada_periodo").on(
      t.empresaId,
      t.jornadaId,
      t.ocorridoEm,
    ),
    index("bem_estar_tema_empresa_usuario").on(t.empresaId, t.usuarioId),
    pgPolicy("bem_estar_tema_empresa", {
      for: "all",
      to: papelAplicacao,
      using: escopoEmpresa(t.empresaId),
      withCheck: escopoEmpresa(t.empresaId),
    }),
  ],
);
