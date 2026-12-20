CREATE TABLE "conteudo_aulas" (
	"id" text PRIMARY KEY,
	"modulo_id" text NOT NULL,
	"posicao" integer NOT NULL,
	"versao_publicada_id" text
);
--> statement-breakpoint
ALTER TABLE "conteudo_aulas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_cursos" (
	"id" text PRIMARY KEY,
	"jornada_id" text NOT NULL,
	"dados" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_cursos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_cursos_publicados" (
	"id" text PRIMARY KEY,
	"jornada_id" text NOT NULL,
	"dados" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_cursos_publicados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_documentos" (
	"id" text PRIMARY KEY,
	"dados" jsonb NOT NULL,
	"versao_publicada_id" text
);
--> statement-breakpoint
ALTER TABLE "conteudo_documentos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_jornadas" (
	"id" text PRIMARY KEY,
	"dados" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_jornadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_modulos" (
	"id" text PRIMARY KEY,
	"curso_id" text NOT NULL,
	"titulo" text NOT NULL,
	"posicao" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_modulos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_versoes_aula" (
	"id" text PRIMARY KEY,
	"aula_id" text NOT NULL,
	"dados" jsonb NOT NULL,
	"publicada" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_versoes_aula" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_versoes_documento" (
	"id" text PRIMARY KEY,
	"documento_id" text NOT NULL,
	"dados" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_versoes_documento" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "conteudo_aulas_modulo_id_posicao_index" ON "conteudo_aulas" ("modulo_id","posicao");--> statement-breakpoint
CREATE INDEX "conteudo_cursos_jornada_id_index" ON "conteudo_cursos" ("jornada_id");--> statement-breakpoint
CREATE INDEX "conteudo_cursos_publicados_jornada_id_index" ON "conteudo_cursos_publicados" ("jornada_id");--> statement-breakpoint
CREATE INDEX "conteudo_modulos_curso_id_posicao_index" ON "conteudo_modulos" ("curso_id","posicao");--> statement-breakpoint
CREATE INDEX "conteudo_versoes_aula_aula_id_publicada_index" ON "conteudo_versoes_aula" ("aula_id","publicada");--> statement-breakpoint
CREATE INDEX "conteudo_versoes_documento_documento_id_index" ON "conteudo_versoes_documento" ("documento_id");--> statement-breakpoint
ALTER TABLE "conteudo_aulas" ADD CONSTRAINT "conteudo_aulas_modulo_id_conteudo_modulos_id_fkey" FOREIGN KEY ("modulo_id") REFERENCES "conteudo_modulos"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_cursos" ADD CONSTRAINT "conteudo_cursos_jornada_id_conteudo_jornadas_id_fkey" FOREIGN KEY ("jornada_id") REFERENCES "conteudo_jornadas"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_cursos_publicados" ADD CONSTRAINT "conteudo_cursos_publicados_id_conteudo_cursos_id_fkey" FOREIGN KEY ("id") REFERENCES "conteudo_cursos"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_cursos_publicados" ADD CONSTRAINT "conteudo_cursos_publicados_jornada_id_conteudo_jornadas_id_fkey" FOREIGN KEY ("jornada_id") REFERENCES "conteudo_jornadas"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_modulos" ADD CONSTRAINT "conteudo_modulos_curso_id_conteudo_cursos_id_fkey" FOREIGN KEY ("curso_id") REFERENCES "conteudo_cursos"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_versoes_aula" ADD CONSTRAINT "conteudo_versoes_aula_aula_id_conteudo_aulas_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "conteudo_aulas"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_versoes_documento" ADD CONSTRAINT "conteudo_versoes_documento_nRB8od8mcWPp_fkey" FOREIGN KEY ("documento_id") REFERENCES "conteudo_documentos"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "conteudo_aulas_plataforma" ON "conteudo_aulas" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_aulas_leitura" ON "conteudo_aulas" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
      "conteudo_aulas"."versao_publicada_id" is not null and
      exists (select 1 from conteudo_modulos m where m.id = "conteudo_aulas"."modulo_id")
    ));--> statement-breakpoint
CREATE POLICY "conteudo_cursos_plataforma" ON "conteudo_cursos" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_cursos_leitura" ON "conteudo_cursos" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (false));--> statement-breakpoint
CREATE POLICY "conteudo_cursos_publicados_plataforma" ON "conteudo_cursos_publicados" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_cursos_publicados_leitura" ON "conteudo_cursos_publicados" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
  nullif(current_setting('app.conteudo_cursos', true), '')::jsonb ? "conteudo_cursos_publicados"."id"
  or nullif(current_setting('app.conteudo_jornadas', true), '')::jsonb ? "conteudo_cursos_publicados"."jornada_id"
));--> statement-breakpoint
CREATE POLICY "conteudo_documentos_plataforma" ON "conteudo_documentos" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_documentos_leitura" ON "conteudo_documentos" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (false));--> statement-breakpoint
CREATE POLICY "conteudo_jornadas_plataforma" ON "conteudo_jornadas" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_jornadas_leitura" ON "conteudo_jornadas" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
    exists (select 1 from conteudo_cursos_publicados c where c.jornada_id = "conteudo_jornadas"."id")
  ));--> statement-breakpoint
CREATE POLICY "conteudo_modulos_plataforma" ON "conteudo_modulos" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_modulos_leitura" ON "conteudo_modulos" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
      exists (select 1 from conteudo_cursos_publicados c where c.id = "conteudo_modulos"."curso_id")
    ));--> statement-breakpoint
CREATE POLICY "conteudo_versoes_aula_plataforma" ON "conteudo_versoes_aula" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_versoes_aula_leitura" ON "conteudo_versoes_aula" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
      "conteudo_versoes_aula"."publicada" and exists (select 1 from conteudo_aulas a where a.id = "conteudo_versoes_aula"."aula_id")
    ));--> statement-breakpoint
CREATE POLICY "conteudo_versoes_documento_plataforma" ON "conteudo_versoes_documento" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_versoes_documento_leitura" ON "conteudo_versoes_documento" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (false));