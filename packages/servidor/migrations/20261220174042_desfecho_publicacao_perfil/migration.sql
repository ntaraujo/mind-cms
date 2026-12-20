ALTER TABLE "eventos_recebidos" ADD COLUMN "prazo_publicacao_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD COLUMN "falha_publicacao" jsonb;