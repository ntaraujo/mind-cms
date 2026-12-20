CREATE TABLE "bem_estar_checkins" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"momento" text NOT NULL,
	"jornada_id" text,
	"questionario_id" text NOT NULL,
	"consentimento_id" text NOT NULL,
	"respondido_em" timestamp with time zone NOT NULL,
	"respostas" jsonb NOT NULL,
	CONSTRAINT "bem_estar_checkin_unico_momento" UNIQUE("empresa_id","usuario_id","momento"),
	CONSTRAINT "bem_estar_checkin_momento_jornada" CHECK (("momento" = 'inicial' and "jornada_id" is null) or ("momento" = 'final' and "jornada_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "bem_estar_checkins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_conclusoes" (
	"empresa_id" text,
	"usuario_id" text,
	"jornada_id" text NOT NULL,
	"concluida_em" timestamp with time zone NOT NULL,
	CONSTRAINT "bem_estar_conclusoes_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_conclusoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_observacoes" (
	"checkin_id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"jornada_id" text,
	"resultados" jsonb NOT NULL,
	"respondido_em" timestamp with time zone NOT NULL,
	"momento" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bem_estar_observacoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_questionarios" (
	"empresa_id" text CONSTRAINT "bem_estar_questionario_ativo_empresa" UNIQUE,
	"questionario" jsonb NOT NULL,
	"id" text GENERATED ALWAYS AS (questionario ->> 'id') STORED,
	CONSTRAINT "bem_estar_questionarios_pkey" PRIMARY KEY("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_questionarios" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_temas" (
	"reflexao_id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"tema" text NOT NULL,
	"ocorrido_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bem_estar_temas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "bem_estar_observacao_empresa_periodo" ON "bem_estar_observacoes" ("empresa_id","respondido_em");--> statement-breakpoint
CREATE INDEX "bem_estar_observacao_empresa_jornada_periodo" ON "bem_estar_observacoes" ("empresa_id","jornada_id","respondido_em");--> statement-breakpoint
CREATE INDEX "bem_estar_observacao_empresa_usuario" ON "bem_estar_observacoes" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE INDEX "bem_estar_tema_empresa_periodo" ON "bem_estar_temas" ("empresa_id","ocorrido_em");--> statement-breakpoint
CREATE INDEX "bem_estar_tema_empresa_jornada_periodo" ON "bem_estar_temas" ("empresa_id","jornada_id","ocorrido_em");--> statement-breakpoint
CREATE INDEX "bem_estar_tema_empresa_usuario" ON "bem_estar_temas" ("empresa_id","usuario_id");--> statement-breakpoint
ALTER TABLE "bem_estar_checkins" ADD CONSTRAINT "bem_estar_checkins_DB0AIwIMoI6z_fkey" FOREIGN KEY ("empresa_id","questionario_id") REFERENCES "bem_estar_questionarios"("empresa_id","id");--> statement-breakpoint
ALTER TABLE "bem_estar_observacoes" ADD CONSTRAINT "bem_estar_observacoes_checkin_id_bem_estar_checkins_id_fkey" FOREIGN KEY ("checkin_id") REFERENCES "bem_estar_checkins"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "bem_estar_respostas_titular_ou_consumidor" ON "bem_estar_checkins" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_checkins"."empresa_id" = current_setting('app.empresa_id', true) and ("bem_estar_checkins"."usuario_id" = current_setting('app.usuario_id', true) or current_setting('app.usuario_id', true) = 'sistema')) WITH CHECK ("bem_estar_checkins"."empresa_id" = current_setting('app.empresa_id', true) and ("bem_estar_checkins"."usuario_id" = current_setting('app.usuario_id', true) or current_setting('app.usuario_id', true) = 'sistema'));--> statement-breakpoint
CREATE POLICY "bem_estar_conclusao_titular_ou_consumidor" ON "bem_estar_conclusoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_conclusoes"."empresa_id" = current_setting('app.empresa_id', true) and ("bem_estar_conclusoes"."usuario_id" = current_setting('app.usuario_id', true) or current_setting('app.usuario_id', true) = 'sistema')) WITH CHECK ("bem_estar_conclusoes"."empresa_id" = current_setting('app.empresa_id', true) and ("bem_estar_conclusoes"."usuario_id" = current_setting('app.usuario_id', true) or current_setting('app.usuario_id', true) = 'sistema'));--> statement-breakpoint
CREATE POLICY "bem_estar_observacao_empresa" ON "bem_estar_observacoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_observacoes"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("bem_estar_observacoes"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_questionario_empresa" ON "bem_estar_questionarios" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_questionarios"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("bem_estar_questionarios"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_tema_empresa" ON "bem_estar_temas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true));