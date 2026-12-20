CREATE TABLE "conteudo_modulos_publicados" (
	"id" text PRIMARY KEY,
	"curso_id" text NOT NULL,
	"titulo" text NOT NULL,
	"posicao" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_modulos_publicados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conteudo_aulas" ADD COLUMN "rascunho_ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "conteudo_aulas" ADD COLUMN "posicao_publicada" integer;--> statement-breakpoint
ALTER TABLE "conteudo_modulos" ADD COLUMN "rascunho_ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "conteudo_modulos_publicados_curso_id_posicao_index" ON "conteudo_modulos_publicados" ("curso_id","posicao");--> statement-breakpoint
ALTER TABLE "conteudo_modulos_publicados" ADD CONSTRAINT "conteudo_modulos_publicados_U3ZP7wG7uRr2_fkey" FOREIGN KEY ("curso_id") REFERENCES "conteudo_cursos_publicados"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "conteudo_modulos_publicados_plataforma" ON "conteudo_modulos_publicados" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_modulos_publicados_leitura" ON "conteudo_modulos_publicados" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (exists (select 1 from conteudo_cursos_publicados c where c.id = "conteudo_modulos_publicados"."curso_id")));--> statement-breakpoint
ALTER POLICY "conteudo_aulas_leitura" ON "conteudo_aulas" TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
      "conteudo_aulas"."versao_publicada_id" is not null and "conteudo_aulas"."posicao_publicada" is not null and
      exists (select 1 from conteudo_modulos_publicados m where m.id = "conteudo_aulas"."modulo_id")
    ));--> statement-breakpoint
ALTER POLICY "conteudo_modulos_leitura" ON "conteudo_modulos" TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (false));