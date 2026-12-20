CREATE TABLE "empresas" (
	"empresa_id" text PRIMARY KEY,
	"nome" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "empresas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "empresas_pacotes_contratados" (
	"empresa_id" text PRIMARY KEY,
	"jornadas" jsonb NOT NULL,
	"cursos" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "empresas_pacotes_contratados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "empresas_politicas_retencao" (
	"empresa_id" text PRIMARY KEY,
	"conversas_tutor_dias" integer NOT NULL,
	CONSTRAINT "empresas_retencao_prazo_positivo" CHECK ("conversas_tutor_dias" > 0)
);
--> statement-breakpoint
ALTER TABLE "empresas_politicas_retencao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "empresas_pacotes_contratados" ADD CONSTRAINT "empresas_pacotes_contratados_s4JotcY9lWrO_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id");--> statement-breakpoint
ALTER TABLE "empresas_politicas_retencao" ADD CONSTRAINT "empresas_politicas_retencao_empresa_id_empresas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("empresa_id");--> statement-breakpoint
CREATE POLICY "empresas_leitura" ON "empresas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("empresas"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "empresas_leitura_plataforma" ON "empresas" AS PERMISSIVE FOR SELECT TO "mind_app" USING (current_setting('app.empresas_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "empresas_criacao" ON "empresas" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("empresas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.empresas_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "empresas_pacotes_leitura" ON "empresas_pacotes_contratados" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("empresas_pacotes_contratados"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "empresas_pacotes_leitura_plataforma" ON "empresas_pacotes_contratados" AS PERMISSIVE FOR SELECT TO "mind_app" USING (current_setting('app.empresas_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "empresas_pacotes_criacao" ON "empresas_pacotes_contratados" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("empresas_pacotes_contratados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.empresas_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "empresas_pacotes_atualizacao" ON "empresas_pacotes_contratados" AS PERMISSIVE FOR UPDATE TO "mind_app" USING ("empresas_pacotes_contratados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.empresas_plataforma', true) = 'true') WITH CHECK ("empresas_pacotes_contratados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.empresas_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "empresas_retencao_leitura" ON "empresas_politicas_retencao" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("empresas_politicas_retencao"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "empresas_retencao_leitura_plataforma" ON "empresas_politicas_retencao" AS PERMISSIVE FOR SELECT TO "mind_app" USING (current_setting('app.empresas_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "empresas_retencao_criacao" ON "empresas_politicas_retencao" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("empresas_politicas_retencao"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.empresas_plataforma', true) = 'true');