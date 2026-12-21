ALTER TABLE "eventos_recebidos" ADD COLUMN "escopo" text;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD COLUMN "saida_id" text;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" DROP CONSTRAINT "eventos_recebidos_pkey";--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD PRIMARY KEY ("id","escopo");--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD CONSTRAINT "eventos_recebidos_saida_id_eventos_saida_id_fkey" FOREIGN KEY ("saida_id") REFERENCES "eventos_saida"("id");