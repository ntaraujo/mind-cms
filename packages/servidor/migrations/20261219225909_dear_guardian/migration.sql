CREATE TABLE "certificados" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"tipo" text NOT NULL,
	"alvo_id" text NOT NULL,
	"codigo_selo" text NOT NULL,
	"emitido_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "certificados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conclusoes" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"tipo" text NOT NULL,
	"alvo_id" text NOT NULL,
	"concluida_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conclusoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "matriculas" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"situacao" text NOT NULL,
	"criada_em" timestamp with time zone NOT NULL,
	"concluida_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "matriculas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "metas_semanais" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"meta_aulas_por_semana" integer NOT NULL,
	"atualizada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "metas_semanais" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "progresso_aulas" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"matricula_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"situacao" text NOT NULL,
	"posicao_atual_segundos" integer NOT NULL,
	"tempo_assistido_segundos" integer NOT NULL,
	"duracao_total_segundos" integer,
	"iniciada_em" timestamp with time zone NOT NULL,
	"concluida_em" timestamp with time zone,
	"atualizada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "progresso_aulas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reflexoes" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"texto_mascarado" text NOT NULL,
	"enviada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reflexoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "certificados_alvo_unico" ON "certificados" ("empresa_id","usuario_id","tipo","alvo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "certificados_codigo_selo_unico" ON "certificados" ("codigo_selo");--> statement-breakpoint
CREATE INDEX "certificados_empresa_usuario_idx" ON "certificados" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "conclusoes_alvo_unico" ON "conclusoes" ("empresa_id","usuario_id","tipo","alvo_id");--> statement-breakpoint
CREATE INDEX "conclusoes_empresa_usuario_idx" ON "conclusoes" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "matriculas_usuario_curso_unico" ON "matriculas" ("empresa_id","usuario_id","curso_id");--> statement-breakpoint
CREATE INDEX "matriculas_empresa_usuario_idx" ON "matriculas" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE INDEX "matriculas_empresa_jornada_idx" ON "matriculas" ("empresa_id","jornada_id");--> statement-breakpoint
CREATE UNIQUE INDEX "metas_semanais_usuario_unico" ON "metas_semanais" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_aulas_usuario_aula_unico" ON "progresso_aulas" ("empresa_id","usuario_id","aula_id");--> statement-breakpoint
CREATE INDEX "progresso_aulas_empresa_matricula_idx" ON "progresso_aulas" ("empresa_id","matricula_id");--> statement-breakpoint
CREATE INDEX "reflexoes_empresa_usuario_idx" ON "reflexoes" ("empresa_id","usuario_id","enviada_em");--> statement-breakpoint
ALTER TABLE "progresso_aulas" ADD CONSTRAINT "progresso_aulas_matricula_id_matriculas_id_fkey" FOREIGN KEY ("matricula_id") REFERENCES "matriculas"("id");--> statement-breakpoint
CREATE POLICY "certificados_por_empresa" ON "certificados" AS PERMISSIVE FOR ALL TO "mind_app" USING ("certificados"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("certificados"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "conclusoes_por_empresa" ON "conclusoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("conclusoes"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("conclusoes"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "matriculas_por_empresa" ON "matriculas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("matriculas"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("matriculas"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "metas_semanais_por_empresa" ON "metas_semanais" AS PERMISSIVE FOR ALL TO "mind_app" USING ("metas_semanais"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("metas_semanais"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "progresso_aulas_por_empresa" ON "progresso_aulas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "reflexoes_do_proprio_aluno" ON "reflexoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("reflexoes"."empresa_id" = current_setting('app.empresa_id', true) and "reflexoes"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("reflexoes"."empresa_id" = current_setting('app.empresa_id', true) and "reflexoes"."usuario_id" = current_setting('app.usuario_id', true));