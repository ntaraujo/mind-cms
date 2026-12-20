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
CREATE INDEX "bem_estar_tema_empresa_periodo" ON "bem_estar_temas" ("empresa_id","ocorrido_em");--> statement-breakpoint
CREATE INDEX "bem_estar_tema_empresa_jornada_periodo" ON "bem_estar_temas" ("empresa_id","jornada_id","ocorrido_em");--> statement-breakpoint
CREATE INDEX "bem_estar_tema_empresa_usuario" ON "bem_estar_temas" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE POLICY "bem_estar_tema_empresa" ON "bem_estar_temas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true));