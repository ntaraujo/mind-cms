ALTER TABLE "eventos_recebidos" ADD COLUMN "escopo" text;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" DROP CONSTRAINT "eventos_recebidos_pkey";--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD PRIMARY KEY ("id","escopo");