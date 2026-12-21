CREATE TABLE "privacidade_consentimentos" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"finalidade" text NOT NULL,
	"decisao" text NOT NULL,
	"registrado_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "privacidade_consentimentos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "privacidade_contagens_mascaramento" (
	"empresa_id" text,
	"categoria" text,
	"quantidade" integer NOT NULL,
	CONSTRAINT "privacidade_contagens_mascaramento_pkey" PRIMARY KEY("empresa_id","categoria")
);
--> statement-breakpoint
ALTER TABLE "privacidade_contagens_mascaramento" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "privacidade_pedidos_titular" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"tipo" text NOT NULL,
	"estado" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"prazo_em" timestamp with time zone NOT NULL,
	"atendido_em" timestamp with time zone,
	"atendido_por" text
);
--> statement-breakpoint
ALTER TABLE "privacidade_pedidos_titular" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "privacidade_auditoria" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text,
	"acao" text NOT NULL,
	"recurso" text NOT NULL,
	"ocorrido_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "privacidade_auditoria" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "privacidade_consentimentos_empresa" ON "privacidade_consentimentos" AS PERMISSIVE FOR ALL TO "mind_app" USING ("empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "privacidade_contagens_mascaramento_empresa" ON "privacidade_contagens_mascaramento" AS PERMISSIVE FOR ALL TO "mind_app" USING ("empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "privacidade_pedidos_titular_empresa" ON "privacidade_pedidos_titular" AS PERMISSIVE FOR ALL TO "mind_app" USING ("empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "privacidade_auditoria_empresa" ON "privacidade_auditoria" AS PERMISSIVE FOR ALL TO "mind_app" USING ("empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("empresa_id" = current_setting('app.empresa_id', true));