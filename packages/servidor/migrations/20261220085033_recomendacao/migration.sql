CREATE TABLE "recomendacao_regras" (
	"empresa_id" text,
	"id" text,
	"ordem" integer NOT NULL,
	"regra" jsonb NOT NULL,
	CONSTRAINT "recomendacao_regras_pkey" PRIMARY KEY("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_regras" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_sinais" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"ocorrido_em" timestamp with time zone NOT NULL,
	"valido_ate" timestamp with time zone,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recomendacao_sinais" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_calculadas" (
	"empresa_id" text,
	"usuario_id" text,
	"calculada_em" timestamp with time zone NOT NULL,
	"decisao" jsonb NOT NULL,
	CONSTRAINT "recomendacao_calculadas_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_calculadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "recomendacao_regras_ordem_idx" ON "recomendacao_regras" ("empresa_id","ordem");--> statement-breakpoint
CREATE INDEX "recomendacao_sinais_usuario_validade_idx" ON "recomendacao_sinais" ("empresa_id","usuario_id","valido_ate");--> statement-breakpoint
CREATE POLICY "recomendacao_regras_empresa" ON "recomendacao_regras" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_regras"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_regras"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "recomendacao_sinais_empresa" ON "recomendacao_sinais" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_sinais"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_sinais"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "recomendacao_calculadas_empresa" ON "recomendacao_calculadas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_calculadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_calculadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));