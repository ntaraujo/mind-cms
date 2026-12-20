CREATE TABLE "metricas_conclusoes_aula" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"aluno_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"ordem_aula" integer NOT NULL,
	"concluida_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_conclusoes_aula" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_conclusoes_curso" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"aluno_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"concluido_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_conclusoes_curso" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_dashboard_cache" (
	"empresa_id" text,
	"filtro" text,
	"resultado" jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "metricas_dashboard_cache_pkey" PRIMARY KEY("empresa_id","filtro")
);
--> statement-breakpoint
ALTER TABLE "metricas_dashboard_cache" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_inicios_aula" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"aluno_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"ordem_aula" integer NOT NULL,
	"iniciada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_inicios_aula" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_inscricoes" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"evento_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"aluno_id" text NOT NULL,
	"confirmada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_inscricoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_matriculas" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"matricula_id" text NOT NULL,
	"aluno_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"criada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_matriculas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_presencas" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"evento_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"aluno_id" text NOT NULL,
	"registrada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_presencas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metricas_respostas_tutor" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"tema" text NOT NULL,
	"teve_fonte" boolean NOT NULL,
	"latencia_ms" integer NOT NULL,
	"respondida_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metricas_respostas_tutor" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_aula_empresa_data_idx" ON "metricas_conclusoes_aula" ("empresa_id","concluida_em");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_aula_empresa_aula_idx" ON "metricas_conclusoes_aula" ("empresa_id","aula_id");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_aula_empresa_curso_idx" ON "metricas_conclusoes_aula" ("empresa_id","curso_id");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_aula_empresa_aluno_aula_idx" ON "metricas_conclusoes_aula" ("empresa_id","aluno_id","curso_id","aula_id");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_aula_empresa_jornada_idx" ON "metricas_conclusoes_aula" ("empresa_id","jornada_id");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_curso_empresa_data_idx" ON "metricas_conclusoes_curso" ("empresa_id","concluido_em");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_curso_empresa_aluno_idx" ON "metricas_conclusoes_curso" ("empresa_id","aluno_id");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_curso_empresa_curso_idx" ON "metricas_conclusoes_curso" ("empresa_id","curso_id");--> statement-breakpoint
CREATE INDEX "metricas_conclusoes_curso_empresa_jornada_idx" ON "metricas_conclusoes_curso" ("empresa_id","jornada_id");--> statement-breakpoint
CREATE INDEX "metricas_inicios_aula_empresa_data_idx" ON "metricas_inicios_aula" ("empresa_id","iniciada_em");--> statement-breakpoint
CREATE INDEX "metricas_inicios_aula_empresa_aula_idx" ON "metricas_inicios_aula" ("empresa_id","aula_id");--> statement-breakpoint
CREATE INDEX "metricas_inicios_aula_empresa_curso_idx" ON "metricas_inicios_aula" ("empresa_id","curso_id");--> statement-breakpoint
CREATE INDEX "metricas_inicios_aula_empresa_aluno_curso_idx" ON "metricas_inicios_aula" ("empresa_id","aluno_id","curso_id");--> statement-breakpoint
CREATE INDEX "metricas_inicios_aula_empresa_jornada_idx" ON "metricas_inicios_aula" ("empresa_id","jornada_id");--> statement-breakpoint
CREATE INDEX "metricas_inscricoes_empresa_data_idx" ON "metricas_inscricoes" ("empresa_id","confirmada_em");--> statement-breakpoint
CREATE INDEX "metricas_inscricoes_empresa_evento_idx" ON "metricas_inscricoes" ("empresa_id","evento_id");--> statement-breakpoint
CREATE INDEX "metricas_inscricoes_empresa_aluno_idx" ON "metricas_inscricoes" ("empresa_id","aluno_id");--> statement-breakpoint
CREATE INDEX "metricas_matriculas_empresa_data_idx" ON "metricas_matriculas" ("empresa_id","criada_em");--> statement-breakpoint
CREATE INDEX "metricas_matriculas_empresa_curso_idx" ON "metricas_matriculas" ("empresa_id","curso_id");--> statement-breakpoint
CREATE INDEX "metricas_matriculas_empresa_jornada_idx" ON "metricas_matriculas" ("empresa_id","jornada_id");--> statement-breakpoint
CREATE INDEX "metricas_matriculas_empresa_aluno_idx" ON "metricas_matriculas" ("empresa_id","aluno_id");--> statement-breakpoint
CREATE INDEX "metricas_presencas_empresa_data_idx" ON "metricas_presencas" ("empresa_id","registrada_em");--> statement-breakpoint
CREATE INDEX "metricas_presencas_empresa_evento_idx" ON "metricas_presencas" ("empresa_id","evento_id");--> statement-breakpoint
CREATE INDEX "metricas_presencas_empresa_aluno_idx" ON "metricas_presencas" ("empresa_id","aluno_id");--> statement-breakpoint
CREATE INDEX "metricas_respostas_tutor_empresa_data_idx" ON "metricas_respostas_tutor" ("empresa_id","respondida_em");--> statement-breakpoint
CREATE INDEX "metricas_respostas_tutor_empresa_tema_idx" ON "metricas_respostas_tutor" ("empresa_id","tema");--> statement-breakpoint
CREATE POLICY "metricas_conclusoes_aula_por_empresa" ON "metricas_conclusoes_aula" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_conclusoes_aula"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_conclusoes_aula"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_conclusoes_curso_por_empresa" ON "metricas_conclusoes_curso" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_conclusoes_curso"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_conclusoes_curso"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_dashboard_cache_por_empresa" ON "metricas_dashboard_cache" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_dashboard_cache"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_dashboard_cache"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_inicios_aula_por_empresa" ON "metricas_inicios_aula" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_inicios_aula"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_inicios_aula"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_inscricoes_por_empresa" ON "metricas_inscricoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_inscricoes"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_inscricoes"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_matriculas_por_empresa" ON "metricas_matriculas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_matriculas"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_matriculas"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_presencas_por_empresa" ON "metricas_presencas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_presencas"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_presencas"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metricas_respostas_tutor_por_empresa" ON "metricas_respostas_tutor" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metricas_respostas_tutor"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metricas_respostas_tutor"."empresa_id" = current_setting('app.empresa_id', true));