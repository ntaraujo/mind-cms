CREATE TABLE "identidade_nome_certificado" (
	"empresa_id" text,
	"usuario_id" text,
	"nome" text NOT NULL,
	CONSTRAINT "identidade_nome_certificado_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "identidade_nome_certificado" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_nome_certificado" ADD CONSTRAINT "identidade_nome_certificado_vinculo" FOREIGN KEY ("empresa_id","usuario_id") REFERENCES "identidade_membro"("empresa_id","usuario_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "identidade_nome_certificado_servico" ON "identidade_nome_certificado" AS PERMISSIVE FOR SELECT TO "mind_app" USING (current_setting('app.escopo', true) = concat('identidade-servico:eventos-ao-vivo:', "identidade_nome_certificado"."empresa_id", ':', "identidade_nome_certificado"."usuario_id"));--> statement-breakpoint
CREATE POLICY "identidade_nome_certificado_criacao" ON "identidade_nome_certificado" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK (current_setting('app.identidade_credenciais', true) = 'sim' and "identidade_nome_certificado"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "identidade_nome_certificado_atualizacao" ON "identidade_nome_certificado" AS PERMISSIVE FOR UPDATE TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim' and "identidade_nome_certificado"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK (current_setting('app.identidade_credenciais', true) = 'sim' and "identidade_nome_certificado"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "identidade_nome_certificado_remocao" ON "identidade_nome_certificado" AS PERMISSIVE FOR DELETE TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim' and "identidade_nome_certificado"."empresa_id" = current_setting('app.empresa_id', true));