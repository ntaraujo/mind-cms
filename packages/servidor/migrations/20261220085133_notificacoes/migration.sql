CREATE TABLE "notificacao_aparelhos" (
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"id" text PRIMARY KEY,
	"endpoint" text NOT NULL,
	"inscricao" jsonb NOT NULL,
	CONSTRAINT "notificacao_aparelho_por_dono" UNIQUE("empresa_id","usuario_id","endpoint")
);
--> statement-breakpoint
ALTER TABLE "notificacao_aparelhos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notificacao_encontros_confirmados" (
	"empresa_id" text,
	"usuario_id" text,
	"evento_id" text,
	CONSTRAINT "notificacao_encontros_confirmados_pkey" PRIMARY KEY("empresa_id","usuario_id","evento_id")
);
--> statement-breakpoint
ALTER TABLE "notificacao_encontros_confirmados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notificacao_enviadas" (
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"id" text PRIMARY KEY,
	"sequencia" bigserial,
	"evento_origem" text NOT NULL,
	"encontro" text,
	"dados" jsonb NOT NULL,
	"lida_em" timestamp with time zone,
	"acao_concluida" boolean DEFAULT false NOT NULL,
	CONSTRAINT "notificacao_por_fato_e_dono" UNIQUE("empresa_id","usuario_id","evento_origem")
);
--> statement-breakpoint
ALTER TABLE "notificacao_enviadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notificacao_preferencias" (
	"empresa_id" text,
	"usuario_id" text,
	"preferencias" jsonb NOT NULL,
	CONSTRAINT "notificacao_preferencias_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "notificacao_preferencias" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "notificacao_caixa_por_dono" ON "notificacao_enviadas" ("empresa_id","usuario_id","sequencia");--> statement-breakpoint
CREATE INDEX "notificacao_encontro_por_dono" ON "notificacao_enviadas" ("empresa_id","usuario_id","encontro");--> statement-breakpoint
CREATE POLICY "notificacao_aparelho_dono" ON "notificacao_aparelhos" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_aparelhos"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_aparelhos"."usuario_id", 'sistema'))) WITH CHECK ("notificacao_aparelhos"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_aparelhos"."usuario_id", 'sistema')));--> statement-breakpoint
CREATE POLICY "notificacao_encontro_confirmado_dono" ON "notificacao_encontros_confirmados" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_encontros_confirmados"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_encontros_confirmados"."usuario_id", 'sistema'))) WITH CHECK ("notificacao_encontros_confirmados"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_encontros_confirmados"."usuario_id", 'sistema')));--> statement-breakpoint
CREATE POLICY "notificacao_enviada_dono" ON "notificacao_enviadas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_enviadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_enviadas"."usuario_id", 'sistema'))) WITH CHECK ("notificacao_enviadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_enviadas"."usuario_id", 'sistema')));--> statement-breakpoint
CREATE POLICY "notificacao_preferencia_dono" ON "notificacao_preferencias" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_preferencias"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_preferencias"."usuario_id", 'sistema'))) WITH CHECK ("notificacao_preferencias"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and (nullif(current_setting('app.usuario_id', true), '') in ("notificacao_preferencias"."usuario_id", 'sistema')));