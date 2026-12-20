ALTER TABLE "privacidade_pedidos_titular" ADD COLUMN "remocao_confirmada_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "privacidade_pedidos_titular" ALTER COLUMN "usuario_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "privacidade_pedidos_titular" ADD CONSTRAINT "privacidade_pedido_recibo_anonimo" CHECK (("usuario_id" IS NOT NULL AND "remocao_confirmada_em" IS NULL)
        OR ("tipo" = 'exclusao' AND "usuario_id" IS NULL AND "remocao_confirmada_em" IS NOT NULL));