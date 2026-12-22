CREATE TABLE "coordenacoes" (
	"geracao" text PRIMARY KEY,
	"tipo" text NOT NULL,
	"empresa_id" text,
	"executar_em" timestamp with time zone NOT NULL,
	"evento_id" text,
	"acao" jsonb,
	"conversa_id" text,
	"usuario_id" text,
	"estado" text NOT NULL,
	"limite_em" timestamp with time zone NOT NULL,
	CONSTRAINT "coordenacoes_global_so_configuracao" CHECK ("empresa_id" is not null or "tipo" = 'configuracao.alterada')
);
--> statement-breakpoint
ALTER TABLE "coordenacoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "obrigacoes_evento" (
	"evento_id" text,
	"consumidor" text,
	"tipo" text NOT NULL,
	"empresa_id" text,
	"estado" text NOT NULL,
	CONSTRAINT "obrigacoes_evento_pkey" PRIMARY KEY("evento_id","consumidor"),
	CONSTRAINT "obrigacoes_evento_global_so_configuracao" CHECK ("empresa_id" is not null or "tipo" = 'configuracao.alterada')
);
--> statement-breakpoint
ALTER TABLE "obrigacoes_evento" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "entregas_webhook" ADD COLUMN "publicacao_id" uuid;--> statement-breakpoint
ALTER TABLE "entregas_webhook" ADD COLUMN "publicacao_expira_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entregas_webhook" ADD COLUMN "publicacao" text;--> statement-breakpoint
ALTER TABLE "obrigacoes_evento" ADD CONSTRAINT "obrigacoes_evento_evento_id_eventos_saida_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "eventos_saida"("id");--> statement-breakpoint
CREATE POLICY "coordenacoes_global_configuracao" ON "coordenacoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("coordenacoes"."empresa_id" is null and "coordenacoes"."tipo" = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global') WITH CHECK ("coordenacoes"."empresa_id" is null and "coordenacoes"."tipo" = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global');--> statement-breakpoint
CREATE POLICY "coordenacoes_por_empresa" ON "coordenacoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("coordenacoes"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("coordenacoes"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "obrigacoes_evento_global_configuracao" ON "obrigacoes_evento" AS PERMISSIVE FOR ALL TO "mind_app" USING ("obrigacoes_evento"."empresa_id" is null and "obrigacoes_evento"."tipo" = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global') WITH CHECK ("obrigacoes_evento"."empresa_id" is null and "obrigacoes_evento"."tipo" = 'configuracao.alterada' and current_setting('app.escopo', true) = 'configuracao-global');--> statement-breakpoint
CREATE POLICY "obrigacoes_evento_por_empresa" ON "obrigacoes_evento" AS PERMISSIVE FOR ALL TO "mind_app" USING ("obrigacoes_evento"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("obrigacoes_evento"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));