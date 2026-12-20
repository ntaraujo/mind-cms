CREATE TABLE "sobrescritas_configuracao" (
	"registro" jsonb NOT NULL,
	"chave" text GENERATED ALWAYS AS (registro -> 'dado' ->> 'chave') STORED NOT NULL,
	"camada" text GENERATED ALWAYS AS (registro -> 'alvo' ->> 'camada') STORED NOT NULL,
	"empresa_id" text GENERATED ALWAYS AS (registro -> 'alvo' ->> 'empresaId') STORED,
	"alvo_id" text GENERATED ALWAYS AS (coalesce(registro -> 'alvo' ->> 'turmaId', registro -> 'alvo' ->> 'trilhaId', registro -> 'alvo' ->> 'alunoId')) STORED,
	CONSTRAINT "sobrescritas_configuracao_alvo_unico" UNIQUE NULLS NOT DISTINCT("chave","camada","empresa_id","alvo_id")
);
--> statement-breakpoint
ALTER TABLE "sobrescritas_configuracao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "sobrescritas_configuracao_empresa_chave" ON "sobrescritas_configuracao" ("empresa_id","chave");--> statement-breakpoint
CREATE POLICY "sobrescritas_configuracao_leitura" ON "sobrescritas_configuracao" AS PERMISSIVE FOR SELECT TO "mind_app" USING (("sobrescritas_configuracao"."camada" <> 'global' and "sobrescritas_configuracao"."empresa_id" = current_setting('app.empresa_id', true)) or ("sobrescritas_configuracao"."camada" = 'global' and "sobrescritas_configuracao"."empresa_id" is null and nullif(current_setting('app.empresa_id', true), '') is not null));--> statement-breakpoint
CREATE POLICY "sobrescritas_configuracao_alteracao" ON "sobrescritas_configuracao" AS PERMISSIVE FOR ALL TO "mind_app" USING (("sobrescritas_configuracao"."camada" <> 'global' and "sobrescritas_configuracao"."empresa_id" = current_setting('app.empresa_id', true)) or ("sobrescritas_configuracao"."camada" = 'global' and "sobrescritas_configuracao"."empresa_id" is null and nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.configuracao_global', true) = 'sim')) WITH CHECK (("sobrescritas_configuracao"."camada" <> 'global' and "sobrescritas_configuracao"."empresa_id" = current_setting('app.empresa_id', true)) or ("sobrescritas_configuracao"."camada" = 'global' and "sobrescritas_configuracao"."empresa_id" is null and nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.configuracao_global', true) = 'sim'));