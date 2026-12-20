DROP POLICY "identidade_nome_certificado_servico" ON "identidade_nome_certificado";--> statement-breakpoint
DROP POLICY "identidade_nome_certificado_criacao" ON "identidade_nome_certificado";--> statement-breakpoint
DROP POLICY "identidade_nome_certificado_atualizacao" ON "identidade_nome_certificado";--> statement-breakpoint
DROP POLICY "identidade_nome_certificado_remocao" ON "identidade_nome_certificado";--> statement-breakpoint
DROP POLICY "identidade_nome_certificado_proprio" ON "identidade_nome_certificado";--> statement-breakpoint
DROP TABLE "identidade_nome_certificado";--> statement-breakpoint
ALTER TABLE "identidade_membro" ADD COLUMN "nome_certificado" text;--> statement-breakpoint
CREATE POLICY "identidade_membro_nome_certificado_servico" ON "identidade_membro" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("identidade_membro"."papel" = 'aluno' and "identidade_membro"."nome_certificado" is not null and current_setting('app.escopo', true) = concat('identidade-servico:eventos-ao-vivo:', length("identidade_membro"."empresa_id"), ':', "identidade_membro"."empresa_id", ':', "identidade_membro"."usuario_id"));