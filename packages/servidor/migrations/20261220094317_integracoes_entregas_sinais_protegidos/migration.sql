CREATE TABLE "destinos_webhook" (
	"empresa_id" text,
	"id" uuid,
	"url" text NOT NULL,
	"segredo_protegido" jsonb NOT NULL,
	"eventos" jsonb NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"removido_em" timestamp with time zone,
	CONSTRAINT "destinos_webhook_pkey" PRIMARY KEY("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "destinos_webhook" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "entregas_webhook" (
	"empresa_id" text,
	"id" uuid,
	"destino_id" uuid NOT NULL,
	"evento_id" text NOT NULL,
	"tipo" text NOT NULL,
	"corpo" text NOT NULL,
	"situacao" text NOT NULL,
	"tentativas" integer NOT NULL,
	"ultima_tentativa_em" timestamp with time zone,
	"codigo_resposta" integer,
	CONSTRAINT "entregas_webhook_pkey" PRIMARY KEY("empresa_id","id"),
	CONSTRAINT "webhook_um_envio_por_evento_destino" UNIQUE("empresa_id","evento_id","destino_id")
);
--> statement-breakpoint
ALTER TABLE "entregas_webhook" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
CREATE TABLE "tentativas_webhook" (
	"empresa_id" text,
	"entrega_id" uuid,
	"numero" integer,
	"iniciada_em" timestamp with time zone NOT NULL,
	"finalizada_em" timestamp with time zone,
	"codigo_resposta" integer,
	"resultado" text,
	CONSTRAINT "tentativas_webhook_pkey" PRIMARY KEY("empresa_id","entrega_id","numero")
);
--> statement-breakpoint
ALTER TABLE "tentativas_webhook" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "destinos_webhook_por_empresa" ON "destinos_webhook" ("empresa_id","removido_em","criado_em");--> statement-breakpoint
CREATE INDEX "entregas_webhook_por_destino" ON "entregas_webhook" ("empresa_id","destino_id","ultima_tentativa_em");--> statement-breakpoint
CREATE INDEX "sinais_integracao_por_validade" ON "sinais_integracao" ("empresa_id","validade_ate");--> statement-breakpoint
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "webhook_destino_da_empresa" FOREIGN KEY ("empresa_id","destino_id") REFERENCES "destinos_webhook"("empresa_id","id");--> statement-breakpoint
ALTER TABLE "tentativas_webhook" ADD CONSTRAINT "webhook_tentativa_da_entrega" FOREIGN KEY ("empresa_id","entrega_id") REFERENCES "entregas_webhook"("empresa_id","id");--> statement-breakpoint
CREATE POLICY "destinos_webhook_por_empresa_rls" ON "destinos_webhook" AS PERMISSIVE FOR ALL TO "mind_app" USING ("destinos_webhook"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("destinos_webhook"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "entregas_webhook_por_empresa_rls" ON "entregas_webhook" AS PERMISSIVE FOR ALL TO "mind_app" USING ("entregas_webhook"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("entregas_webhook"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "sinais_integracao_por_empresa_rls" ON "sinais_integracao" AS PERMISSIVE FOR ALL TO "mind_app" USING ("sinais_integracao"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("sinais_integracao"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "tentativas_webhook_por_empresa_rls" ON "tentativas_webhook" AS PERMISSIVE FOR ALL TO "mind_app" USING ("tentativas_webhook"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("tentativas_webhook"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));