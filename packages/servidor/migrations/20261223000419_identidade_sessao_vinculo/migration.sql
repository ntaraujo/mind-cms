ALTER TABLE "identidade_sessao" ADD COLUMN "vinculo_empresa_id" text;--> statement-breakpoint
ALTER TABLE "identidade_sessao" ADD COLUMN "vinculo_papel" text;--> statement-breakpoint
ALTER TABLE "identidade_sessao" ADD CONSTRAINT "identidade_sessao_vinculo_empresa_id_identidade_empresa_id_fkey" FOREIGN KEY ("vinculo_empresa_id") REFERENCES "identidade_empresa"("id") ON DELETE SET NULL;