ALTER TABLE "eventos_recebidos" ADD COLUMN "saida_id" text;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD COLUMN "publicado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD CONSTRAINT "eventos_recebidos_saida_id_eventos_saida_id_fkey" FOREIGN KEY ("saida_id") REFERENCES "eventos_saida"("id");