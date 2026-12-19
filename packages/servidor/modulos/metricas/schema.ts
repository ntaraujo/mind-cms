import type {
  AulaId,
  CursoId,
  Dashboard,
  EmpresaId,
  EventoAoVivoId,
  EventoDominioId,
  JornadaId,
  MatriculaId,
  UsuarioId,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

const colunaIdEvento = () => text("id").primaryKey().$type<EventoDominioId>();

const colunaEmpresa = () => text("empresa_id").notNull().$type<EmpresaId>();

const colunaData = (nome: string) =>
  timestamp(nome, { withTimezone: true, mode: "string" }).notNull();

export const metricasMatriculas = pgTable.withRLS(
  "metricas_matriculas",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    matriculaId: text("matricula_id").notNull().$type<MatriculaId>(),
    alunoId: text("aluno_id").notNull().$type<UsuarioId>(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    criadaEm: colunaData("criada_em"),
  },
  (tabela) => [
    pgPolicy("metricas_matriculas_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_matriculas_empresa_data_idx").on(
      tabela.empresaId,
      tabela.criadaEm,
    ),
    index("metricas_matriculas_empresa_curso_idx").on(
      tabela.empresaId,
      tabela.cursoId,
    ),
    index("metricas_matriculas_empresa_jornada_idx").on(
      tabela.empresaId,
      tabela.jornadaId,
    ),
    index("metricas_matriculas_empresa_aluno_idx").on(
      tabela.empresaId,
      tabela.alunoId,
    ),
  ],
);

export const metricasIniciosAula = pgTable.withRLS(
  "metricas_inicios_aula",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    alunoId: text("aluno_id").notNull().$type<UsuarioId>(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    aulaId: text("aula_id").notNull().$type<AulaId>(),
    ordemAula: integer("ordem_aula").notNull(),
    iniciadaEm: colunaData("iniciada_em"),
  },
  (tabela) => [
    pgPolicy("metricas_inicios_aula_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_inicios_aula_empresa_data_idx").on(
      tabela.empresaId,
      tabela.iniciadaEm,
    ),
    index("metricas_inicios_aula_empresa_aula_idx").on(
      tabela.empresaId,
      tabela.aulaId,
    ),
    index("metricas_inicios_aula_empresa_curso_idx").on(
      tabela.empresaId,
      tabela.cursoId,
    ),
    index("metricas_inicios_aula_empresa_aluno_curso_idx").on(
      tabela.empresaId,
      tabela.alunoId,
      tabela.cursoId,
    ),
    index("metricas_inicios_aula_empresa_jornada_idx").on(
      tabela.empresaId,
      tabela.jornadaId,
    ),
  ],
);

export const metricasConclusoesAula = pgTable.withRLS(
  "metricas_conclusoes_aula",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    alunoId: text("aluno_id").notNull().$type<UsuarioId>(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    aulaId: text("aula_id").notNull().$type<AulaId>(),
    ordemAula: integer("ordem_aula").notNull(),
    concluidaEm: colunaData("concluida_em"),
  },
  (tabela) => [
    pgPolicy("metricas_conclusoes_aula_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_conclusoes_aula_empresa_data_idx").on(
      tabela.empresaId,
      tabela.concluidaEm,
    ),
    index("metricas_conclusoes_aula_empresa_aula_idx").on(
      tabela.empresaId,
      tabela.aulaId,
    ),
    index("metricas_conclusoes_aula_empresa_curso_idx").on(
      tabela.empresaId,
      tabela.cursoId,
    ),
    index("metricas_conclusoes_aula_empresa_aluno_aula_idx").on(
      tabela.empresaId,
      tabela.alunoId,
      tabela.cursoId,
      tabela.aulaId,
    ),
    index("metricas_conclusoes_aula_empresa_jornada_idx").on(
      tabela.empresaId,
      tabela.jornadaId,
    ),
  ],
);

export const metricasConclusoesCurso = pgTable.withRLS(
  "metricas_conclusoes_curso",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    alunoId: text("aluno_id").notNull().$type<UsuarioId>(),
    cursoId: text("curso_id").notNull().$type<CursoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    concluidoEm: colunaData("concluido_em"),
  },
  (tabela) => [
    pgPolicy("metricas_conclusoes_curso_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_conclusoes_curso_empresa_data_idx").on(
      tabela.empresaId,
      tabela.concluidoEm,
    ),
    index("metricas_conclusoes_curso_empresa_aluno_idx").on(
      tabela.empresaId,
      tabela.alunoId,
    ),
    index("metricas_conclusoes_curso_empresa_curso_idx").on(
      tabela.empresaId,
      tabela.cursoId,
    ),
    index("metricas_conclusoes_curso_empresa_jornada_idx").on(
      tabela.empresaId,
      tabela.jornadaId,
    ),
  ],
);

export const metricasPresencas = pgTable.withRLS(
  "metricas_presencas",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    eventoId: text("evento_id").notNull().$type<EventoAoVivoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    alunoId: text("aluno_id").notNull().$type<UsuarioId>(),
    registradaEm: colunaData("registrada_em"),
  },
  (tabela) => [
    pgPolicy("metricas_presencas_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_presencas_empresa_data_idx").on(
      tabela.empresaId,
      tabela.registradaEm,
    ),
    index("metricas_presencas_empresa_evento_idx").on(
      tabela.empresaId,
      tabela.eventoId,
    ),
    index("metricas_presencas_empresa_aluno_idx").on(
      tabela.empresaId,
      tabela.alunoId,
    ),
  ],
);

export const metricasInscricoes = pgTable.withRLS(
  "metricas_inscricoes",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    eventoId: text("evento_id").notNull().$type<EventoAoVivoId>(),
    jornadaId: text("jornada_id").notNull().$type<JornadaId>(),
    alunoId: text("aluno_id").notNull().$type<UsuarioId>(),
    confirmadaEm: colunaData("confirmada_em"),
  },
  (tabela) => [
    pgPolicy("metricas_inscricoes_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_inscricoes_empresa_data_idx").on(
      tabela.empresaId,
      tabela.confirmadaEm,
    ),
    index("metricas_inscricoes_empresa_evento_idx").on(
      tabela.empresaId,
      tabela.eventoId,
    ),
    index("metricas_inscricoes_empresa_aluno_idx").on(
      tabela.empresaId,
      tabela.alunoId,
    ),
  ],
);

export const metricasRespostasTutor = pgTable.withRLS(
  "metricas_respostas_tutor",
  {
    id: colunaIdEvento(),
    empresaId: colunaEmpresa(),
    tema: text("tema").notNull(),
    teveFonte: boolean("teve_fonte").notNull(),
    latenciaMs: integer("latencia_ms").notNull(),
    respondidaEm: colunaData("respondida_em"),
  },
  (tabela) => [
    pgPolicy("metricas_respostas_tutor_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    index("metricas_respostas_tutor_empresa_data_idx").on(
      tabela.empresaId,
      tabela.respondidaEm,
    ),
    index("metricas_respostas_tutor_empresa_tema_idx").on(
      tabela.empresaId,
      tabela.tema,
    ),
  ],
);

export const metricasDashboardCache = pgTable.withRLS(
  "metricas_dashboard_cache",
  {
    empresaId: colunaEmpresa(),
    filtro: text("filtro").notNull(),
    resultado: jsonb("resultado").$type<Dashboard>().notNull(),
    atualizadoEm: timestamp("atualizado_em", {
      withTimezone: true,
      mode: "string",
    })
      .notNull()
      .defaultNow(),
  },
  (tabela) => [
    pgPolicy("metricas_dashboard_cache_por_empresa", {
      for: "all",
      to: "mind_app",
      using: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
      withCheck: sql`${tabela.empresaId} = current_setting('app.empresa_id', true)`,
    }),
    primaryKey({ columns: [tabela.empresaId, tabela.filtro] }),
  ],
);
