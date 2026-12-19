ALTER ROLE "mind_app" WITH LOGIN;--> statement-breakpoint
GRANT USAGE ON SCHEMA "public" TO "mind_app";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "eventos_saida", "eventos_recebidos" TO "mind_app";--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "mind_app";--> statement-breakpoint
ALTER TABLE "eventos_saida" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" FORCE ROW LEVEL SECURITY;
