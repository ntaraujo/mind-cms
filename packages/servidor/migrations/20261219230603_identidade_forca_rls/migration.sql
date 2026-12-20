-- Drizzle gera ENABLE; FORCE mantém o proprietário sujeito ao isolamento.
ALTER TABLE "identidade_chave_api" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_conta" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_convite" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_empresa" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_membro" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_sessao" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_usuario" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "identidade_verificacao" FORCE ROW LEVEL SECURITY;
