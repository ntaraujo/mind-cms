CREATE TABLE "sinais_integracao" (
	"empresa_id" text,
	"evento_id" text,
	"recebido_em" timestamp with time zone NOT NULL,
	"validade_ate" timestamp with time zone,
	"payload" jsonb NOT NULL,
	CONSTRAINT "sinais_integracao_pkey" PRIMARY KEY("empresa_id","evento_id")
);
--> statement-breakpoint
ALTER TABLE "sinais_integracao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "sinais_integracao_por_validade" ON "sinais_integracao" ("empresa_id","validade_ate");--> statement-breakpoint
CREATE POLICY "sinais_integracao_por_empresa_rls" ON "sinais_integracao" AS PERMISSIVE FOR ALL TO "mind_app" USING ("sinais_integracao"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("sinais_integracao"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));