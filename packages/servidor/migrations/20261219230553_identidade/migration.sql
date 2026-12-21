CREATE TABLE "identidade_chave_api" (
	"id" text PRIMARY KEY,
	"configuracao_id" text DEFAULT 'default' NOT NULL,
	"empresa_id" text NOT NULL,
	"nome" text,
	"inicio" text,
	"prefixo" text,
	"chave_hash" text NOT NULL UNIQUE,
	"ativa" boolean DEFAULT true,
	"intervalo_recarga" integer,
	"quantidade_recarga" integer,
	"ultima_recarga" timestamp with time zone,
	"limite_ativo" boolean DEFAULT true,
	"janela_limite" integer,
	"maximo_limite" integer,
	"total_requisicoes" integer DEFAULT 0,
	"restantes" integer,
	"ultima_requisicao" timestamp with time zone,
	"expira_em" timestamp with time zone,
	"escopos" text,
	"metadados" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_chave_api" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_conta" (
	"id" text PRIMARY KEY,
	"conta_id" text NOT NULL,
	"provedor_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"token_acesso" text,
	"token_renovacao" text,
	"token_identidade" text,
	"acesso_expira_em" timestamp with time zone,
	"renovacao_expira_em" timestamp with time zone,
	"escopo" text,
	"senha_hash" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_conta" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_convite" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"email" text NOT NULL,
	"papel" text,
	"estado" text DEFAULT 'pending' NOT NULL,
	"autor_id" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_convite" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_empresa" (
	"id" text PRIMARY KEY,
	"nome" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"logo" text,
	"metadados" text,
	"criado_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_empresa" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_membro" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"papel" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_membro" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_sessao" (
	"id" text PRIMARY KEY,
	"token" text NOT NULL UNIQUE,
	"usuario_id" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"endereco_ip" text,
	"agente_navegador" text,
	"identidade_simulada_por" text,
	"empresa_ativa_id" text,
	"ver_como_aluno" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_sessao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_usuario" (
	"id" text PRIMARY KEY,
	"nome" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verificado" boolean DEFAULT false NOT NULL,
	"imagem" text,
	"papel" text,
	"banido" boolean DEFAULT false,
	"motivo_banimento" text,
	"fim_banimento" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_usuario" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "identidade_verificacao" (
	"id" text PRIMARY KEY,
	"identificador" text NOT NULL,
	"valor" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identidade_verificacao" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "identidade_chave_empresa_idx" ON "identidade_chave_api" ("empresa_id");--> statement-breakpoint
CREATE INDEX "identidade_conta_usuario_idx" ON "identidade_conta" ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "identidade_conta_provedor_conta_idx" ON "identidade_conta" ("provedor_id","conta_id");--> statement-breakpoint
CREATE INDEX "identidade_convite_empresa_email_idx" ON "identidade_convite" ("empresa_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "identidade_membro_empresa_usuario_idx" ON "identidade_membro" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE INDEX "identidade_membro_usuario_idx" ON "identidade_membro" ("usuario_id");--> statement-breakpoint
CREATE INDEX "identidade_sessao_usuario_idx" ON "identidade_sessao" ("usuario_id");--> statement-breakpoint
CREATE INDEX "identidade_verificacao_identificador_idx" ON "identidade_verificacao" ("identificador");--> statement-breakpoint
ALTER TABLE "identidade_chave_api" ADD CONSTRAINT "identidade_chave_api_empresa_id_identidade_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "identidade_empresa"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_conta" ADD CONSTRAINT "identidade_conta_usuario_id_identidade_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "identidade_usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_convite" ADD CONSTRAINT "identidade_convite_empresa_id_identidade_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "identidade_empresa"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_convite" ADD CONSTRAINT "identidade_convite_autor_id_identidade_usuario_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "identidade_usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_membro" ADD CONSTRAINT "identidade_membro_empresa_id_identidade_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "identidade_empresa"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_membro" ADD CONSTRAINT "identidade_membro_usuario_id_identidade_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "identidade_usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_sessao" ADD CONSTRAINT "identidade_sessao_usuario_id_identidade_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "identidade_usuario"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "identidade_sessao" ADD CONSTRAINT "identidade_sessao_empresa_ativa_id_identidade_empresa_id_fkey" FOREIGN KEY ("empresa_ativa_id") REFERENCES "identidade_empresa"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE POLICY "identidade_chave_empresa" ON "identidade_chave_api" AS PERMISSIVE FOR ALL TO "mind_app" USING ("identidade_chave_api"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("identidade_chave_api"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "identidade_chave_verificar" ON "identidade_chave_api" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("identidade_chave_api"."chave_hash" = current_setting('app.identidade_chave_hash', true));--> statement-breakpoint
CREATE POLICY "identidade_chave_consumir" ON "identidade_chave_api" AS PERMISSIVE FOR UPDATE TO "mind_app" USING ("identidade_chave_api"."chave_hash" = current_setting('app.identidade_chave_hash', true)) WITH CHECK ("identidade_chave_api"."chave_hash" = current_setting('app.identidade_chave_hash', true));--> statement-breakpoint
CREATE POLICY "identidade_conta_credenciais" ON "identidade_conta" AS PERMISSIVE FOR ALL TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim') WITH CHECK (current_setting('app.identidade_credenciais', true) = 'sim');--> statement-breakpoint
CREATE POLICY "identidade_convite_empresa" ON "identidade_convite" AS PERMISSIVE FOR ALL TO "mind_app" USING ("identidade_convite"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("identidade_convite"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "identidade_empresa_contexto" ON "identidade_empresa" AS PERMISSIVE FOR ALL TO "mind_app" USING ("identidade_empresa"."id" = current_setting('app.empresa_id', true)) WITH CHECK ("identidade_empresa"."id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "identidade_membro_empresa" ON "identidade_membro" AS PERMISSIVE FOR ALL TO "mind_app" USING ("identidade_membro"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("identidade_membro"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "identidade_membro_proprio" ON "identidade_membro" AS PERMISSIVE FOR SELECT TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim' and "identidade_membro"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "identidade_sessao_credenciais" ON "identidade_sessao" AS PERMISSIVE FOR ALL TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim') WITH CHECK (current_setting('app.identidade_credenciais', true) = 'sim');--> statement-breakpoint
CREATE POLICY "identidade_usuario_credenciais" ON "identidade_usuario" AS PERMISSIVE FOR ALL TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim') WITH CHECK (current_setting('app.identidade_credenciais', true) = 'sim');--> statement-breakpoint
CREATE POLICY "identidade_verificacao_credenciais" ON "identidade_verificacao" AS PERMISSIVE FOR ALL TO "mind_app" USING (current_setting('app.identidade_credenciais', true) = 'sim') WITH CHECK (current_setting('app.identidade_credenciais', true) = 'sim');