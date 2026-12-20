ALTER TABLE "notificacao_preferencias" ADD COLUMN "sequencia" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "notificacao_enviadas" ALTER COLUMN "sequencia" DROP DEFAULT;--> statement-breakpoint
DROP SEQUENCE "notificacao_enviadas_sequencia_seq";--> statement-breakpoint
ALTER TABLE "notificacao_enviadas" ALTER COLUMN "sequencia" SET DATA TYPE bigint USING "sequencia"::bigint;