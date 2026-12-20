CREATE TABLE "privacidade_marcadores_exclusao" (
	"empresa_id" text,
	"usuario_id" text,
	"removido_em" timestamp with time zone NOT NULL,
	"expurgar_em" timestamp with time zone NOT NULL,
	CONSTRAINT "privacidade_marcadores_exclusao_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "privacidade_marcadores_exclusao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "privacidade_auditoria" ADD COLUMN "origem" text NOT NULL;--> statement-breakpoint
CREATE POLICY "privacidade_marcadores_exclusao_empresa" ON "privacidade_marcadores_exclusao" AS PERMISSIVE FOR ALL TO "mind_app" USING ("empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("empresa_id" = current_setting('app.empresa_id', true));