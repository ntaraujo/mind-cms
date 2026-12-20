CREATE TABLE "recomendacao_perfis" (
	"empresa_id" text,
	"usuario_id" text,
	"respondido_em" timestamp with time zone NOT NULL,
	"perfil" jsonb NOT NULL,
	CONSTRAINT "recomendacao_perfis_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_perfis" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "recomendacao_perfis_empresa" ON "recomendacao_perfis" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_perfis"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_perfis"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));