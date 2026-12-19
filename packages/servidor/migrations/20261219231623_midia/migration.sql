CREATE TABLE "arquivos_midia" (
	"id" text PRIMARY KEY,
	"chave_r2" text NOT NULL UNIQUE,
	"tipo" text NOT NULL,
	"tamanho_bytes" bigint NOT NULL,
	"etag" text NOT NULL,
	"duracao_segundos" integer,
	"empresa_id" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "arquivos_midia" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "arquivos_midia_por_empresa" ON "arquivos_midia" AS PERMISSIVE FOR ALL TO "mind_app" USING ("arquivos_midia"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("arquivos_midia"."empresa_id" = current_setting('app.empresa_id', true));