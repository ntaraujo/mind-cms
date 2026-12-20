CREATE TABLE "arquivos_midia" (
	"id" text PRIMARY KEY,
	"chave_r2" text NOT NULL UNIQUE,
	"tipo" text NOT NULL,
	"tamanho_bytes" bigint NOT NULL,
	"etag" text NOT NULL,
	"duracao_segundos" integer,
	"escopo" text NOT NULL,
	"empresa_id" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "arquivos_midia_escopo_proprietario" CHECK (("escopo" = 'catalogo' and "empresa_id" is null) or ("escopo" = 'privada' and "empresa_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "arquivos_midia" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "arquivos_midia_leitura" ON "arquivos_midia" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.usuario_id', true), '') is not null and
        ("arquivos_midia"."escopo" = 'catalogo' or "arquivos_midia"."empresa_id" = current_setting('app.empresa_id', true)));--> statement-breakpoint
CREATE POLICY "arquivos_midia_insercao" ON "arquivos_midia" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK (nullif(current_setting('app.usuario_id', true), '') is not null and
        (("arquivos_midia"."escopo" = 'catalogo' and current_setting('app.midia_plataforma', true) = 'sim') or
          ("arquivos_midia"."escopo" = 'privada' and "arquivos_midia"."empresa_id" = current_setting('app.empresa_id', true))));