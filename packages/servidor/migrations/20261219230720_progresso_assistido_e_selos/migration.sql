CREATE TABLE "selos_publicos" (
	"codigo_selo" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"tipo" text NOT NULL,
	"titulo" text NOT NULL,
	"pessoa" text NOT NULL,
	"emitido_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "selos_publicos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "certificados" ADD COLUMN "alvo" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "progresso_aulas" ADD COLUMN "trechos_assistidos" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "reflexoes" ADD COLUMN "curso_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "reflexoes" ADD COLUMN "pergunta" text NOT NULL;--> statement-breakpoint
ALTER TABLE "certificados" DROP COLUMN "tipo";--> statement-breakpoint
ALTER TABLE "certificados" DROP COLUMN "alvo_id";--> statement-breakpoint
ALTER TABLE "progresso_aulas" ALTER COLUMN "posicao_atual_segundos" SET DATA TYPE double precision USING "posicao_atual_segundos"::double precision;--> statement-breakpoint
ALTER TABLE "progresso_aulas" ALTER COLUMN "tempo_assistido_segundos" SET DATA TYPE double precision USING "tempo_assistido_segundos"::double precision;--> statement-breakpoint
CREATE UNIQUE INDEX "certificados_alvo_unico" ON "certificados" ("empresa_id","usuario_id",("alvo"->>'tipo'),(coalesce("alvo"->>'cursoId', "alvo"->>'jornadaId')));--> statement-breakpoint
CREATE POLICY "selos_publicos_emissao_do_titular" ON "selos_publicos" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("selos_publicos"."empresa_id" = current_setting('app.empresa_id', true) and "selos_publicos"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "selos_publicos_consulta_por_codigo" ON "selos_publicos" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("selos_publicos"."codigo_selo" = current_setting('app.codigo_selo', true));--> statement-breakpoint
ALTER POLICY "certificados_por_empresa" ON "certificados" TO "mind_app" USING ("certificados"."empresa_id" = current_setting('app.empresa_id', true) and "certificados"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("certificados"."empresa_id" = current_setting('app.empresa_id', true) and "certificados"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
ALTER POLICY "conclusoes_por_empresa" ON "conclusoes" TO "mind_app" USING ("conclusoes"."empresa_id" = current_setting('app.empresa_id', true) and "conclusoes"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("conclusoes"."empresa_id" = current_setting('app.empresa_id', true) and "conclusoes"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
ALTER POLICY "matriculas_por_empresa" ON "matriculas" TO "mind_app" USING ("matriculas"."empresa_id" = current_setting('app.empresa_id', true) and "matriculas"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("matriculas"."empresa_id" = current_setting('app.empresa_id', true) and "matriculas"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
ALTER POLICY "metas_semanais_por_empresa" ON "metas_semanais" TO "mind_app" USING ("metas_semanais"."empresa_id" = current_setting('app.empresa_id', true) and "metas_semanais"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("metas_semanais"."empresa_id" = current_setting('app.empresa_id', true) and "metas_semanais"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
ALTER POLICY "progresso_aulas_por_empresa" ON "progresso_aulas" TO "mind_app" USING ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_aulas"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_aulas"."usuario_id" = current_setting('app.usuario_id', true));