CREATE ROLE "mind_app";--> statement-breakpoint
CREATE TABLE "eventos_recebidos" (
	"id" text PRIMARY KEY,
	"tipo" text NOT NULL,
	"empresa_id" text NOT NULL,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "eventos_saida" (
	"id" text PRIMARY KEY,
	"tipo" text NOT NULL,
	"versao" integer NOT NULL,
	"empresa_id" text NOT NULL,
	"ocorrido_em" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "eventos_saida" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "eventos_recebidos_por_empresa" ON "eventos_recebidos" AS PERMISSIVE FOR ALL TO "mind_app" USING ("eventos_recebidos"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("eventos_recebidos"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "eventos_saida_por_empresa" ON "eventos_saida" AS PERMISSIVE FOR ALL TO "mind_app" USING ("eventos_saida"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("eventos_saida"."empresa_id" = current_setting('app.empresa_id', true));