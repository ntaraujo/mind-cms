CREATE TABLE "conteudo_aulas_publicadas" (
	"aula_id" text PRIMARY KEY,
	"versao_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_aulas_publicadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_aulas_topologia_publicada" (
	"aula_id" text PRIMARY KEY,
	"modulo_id" text NOT NULL,
	"posicao" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_aulas_topologia_publicada" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conteudo_documentos_publicados" (
	"documento_id" text PRIMARY KEY,
	"versao_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conteudo_documentos_publicados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_recebimentos" (
	"evento_id" text,
	"empresa_id" text,
	"usuario_id" text,
	"saida_id" text,
	CONSTRAINT "recomendacao_recebimentos_pkey" PRIMARY KEY("evento_id","empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_recebimentos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" DROP CONSTRAINT "eventos_recebidos_saida_id_eventos_saida_id_fkey";--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD COLUMN "consumidor" text;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "recebimento_origem_id" text;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "recebimento_origem_consumidor" text;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "tentativa_publicacao_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "tentativa_publicacao_criada_em" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "tentativa_publicacao_expira_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "desfecho_publicacao" text;--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD COLUMN "registrado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "privacidade_consentimentos" ADD COLUMN "ordem" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "tutor_publicacoes" ADD COLUMN "falhas_transcricao" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "eventos_recebidos" DROP COLUMN "escopo";--> statement-breakpoint
ALTER TABLE "eventos_recebidos" DROP COLUMN "saida_id";--> statement-breakpoint
ALTER TABLE "conteudo_aulas" DROP COLUMN "versao_publicada_id";--> statement-breakpoint
ALTER TABLE "conteudo_aulas" DROP COLUMN "posicao_publicada";--> statement-breakpoint
ALTER TABLE "conteudo_documentos" DROP COLUMN "versao_publicada_id";--> statement-breakpoint
ALTER TABLE "notificacao_enviadas" DROP COLUMN "planejamento_push";--> statement-breakpoint
ALTER TABLE "eventos_recebidos" ADD PRIMARY KEY ("id","consumidor");--> statement-breakpoint
CREATE UNIQUE INDEX "privacidade_consentimentos_ordem" ON "privacidade_consentimentos" ("empresa_id","usuario_id","finalidade","ordem");--> statement-breakpoint
CREATE INDEX "conteudo_aulas_topologia_publicada_modulo_id_posicao_index" ON "conteudo_aulas_topologia_publicada" ("modulo_id","posicao");--> statement-breakpoint
ALTER TABLE "eventos_saida" ADD CONSTRAINT "eventos_saida_PVjhj2zNgURz_fkey" FOREIGN KEY ("recebimento_origem_id","recebimento_origem_consumidor") REFERENCES "eventos_recebidos"("id","consumidor");--> statement-breakpoint
ALTER TABLE "conteudo_aulas_publicadas" ADD CONSTRAINT "conteudo_aulas_publicadas_aula_id_conteudo_aulas_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "conteudo_aulas"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_aulas_publicadas" ADD CONSTRAINT "conteudo_aulas_publicadas_PRPje8OdfHDQ_fkey" FOREIGN KEY ("versao_id") REFERENCES "conteudo_versoes_aula"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_aulas_topologia_publicada" ADD CONSTRAINT "conteudo_aulas_topologia_publicada_MXXA8xOyDIqQ_fkey" FOREIGN KEY ("aula_id") REFERENCES "conteudo_aulas"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_aulas_topologia_publicada" ADD CONSTRAINT "conteudo_aulas_topologia_publicada_M9hRFLMv7yMb_fkey" FOREIGN KEY ("modulo_id") REFERENCES "conteudo_modulos_publicados"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_documentos_publicados" ADD CONSTRAINT "conteudo_documentos_publicados_QdN60ULQGAnH_fkey" FOREIGN KEY ("documento_id") REFERENCES "conteudo_documentos"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conteudo_documentos_publicados" ADD CONSTRAINT "conteudo_documentos_publicados_fsVqW5htLfaK_fkey" FOREIGN KEY ("versao_id") REFERENCES "conteudo_versoes_documento"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "conteudo_aulas_publicadas_plataforma" ON "conteudo_aulas_publicadas" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_aulas_publicadas_leitura" ON "conteudo_aulas_publicadas" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (exists (
      select 1 from conteudo_aulas_topologia_publicada p where p.aula_id = "conteudo_aulas_publicadas"."aula_id"
    )));--> statement-breakpoint
CREATE POLICY "conteudo_aulas_publicadas_fato_tutor" ON "conteudo_aulas_publicadas" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and "conteudo_aulas_publicadas"."aula_id" = nullif(current_setting('app.conteudo_fato_aula', true), ''));--> statement-breakpoint
CREATE POLICY "conteudo_aulas_topologia_publicada_plataforma" ON "conteudo_aulas_topologia_publicada" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_aulas_topologia_publicada_leitura" ON "conteudo_aulas_topologia_publicada" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (exists (
      select 1 from conteudo_modulos_publicados m where m.id = "conteudo_aulas_topologia_publicada"."modulo_id"
    )));--> statement-breakpoint
CREATE POLICY "conteudo_cursos_publicados_fato_tutor" ON "conteudo_cursos_publicados" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and "conteudo_cursos_publicados"."id" = nullif(current_setting('app.conteudo_fato_curso', true), ''));--> statement-breakpoint
CREATE POLICY "conteudo_documentos_publicados_plataforma" ON "conteudo_documentos_publicados" AS PERMISSIVE FOR ALL TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true') WITH CHECK (nullif(current_setting('app.empresa_id', true), '') is not null and current_setting('app.conteudo_plataforma', true) = 'true');--> statement-breakpoint
CREATE POLICY "conteudo_documentos_publicados_leitura" ON "conteudo_documentos_publicados" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (current_setting('app.escopo', true) = 'empresa'
        and nullif(current_setting('app.usuario_id', true), '') is not null
        and nullif(current_setting('app.conteudo_papeis_sessao', true), '')::jsonb ? 'aluno'));--> statement-breakpoint
CREATE POLICY "conteudo_documentos_publicados_fato_tutor" ON "conteudo_documentos_publicados" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and "conteudo_documentos_publicados"."documento_id" = nullif(current_setting('app.conteudo_fato_documento', true), ''));--> statement-breakpoint
CREATE POLICY "conteudo_versoes_aula_fato_tutor" ON "conteudo_versoes_aula" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and "conteudo_versoes_aula"."publicada" and "conteudo_versoes_aula"."aula_id" = nullif(current_setting('app.conteudo_fato_aula', true), '') and exists (select 1 from conteudo_aulas_publicadas a where a.aula_id = "conteudo_versoes_aula"."aula_id" and a.versao_id = "conteudo_versoes_aula"."id"));--> statement-breakpoint
CREATE POLICY "conteudo_versoes_documento_fato_tutor" ON "conteudo_versoes_documento" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and "conteudo_versoes_documento"."documento_id" = nullif(current_setting('app.conteudo_fato_documento', true), '') and exists (select 1 from conteudo_documentos_publicados d where d.documento_id = "conteudo_versoes_documento"."documento_id" and d.versao_id = "conteudo_versoes_documento"."id"));--> statement-breakpoint
CREATE POLICY "recomendacao_recebimentos_empresa" ON "recomendacao_recebimentos" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_recebimentos"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_recebimentos"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
ALTER POLICY "conteudo_aulas_leitura" ON "conteudo_aulas" TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (false));--> statement-breakpoint
ALTER POLICY "conteudo_versoes_aula_leitura" ON "conteudo_versoes_aula" TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and (
      nullif(current_setting('app.conteudo_fato_aula', true), '') is null and
      "conteudo_versoes_aula"."publicada" and exists (select 1 from conteudo_aulas_publicadas a
        inner join conteudo_aulas_topologia_publicada p on p.aula_id = a.aula_id
        where a.aula_id = "conteudo_versoes_aula"."aula_id" and a.versao_id = "conteudo_versoes_aula"."id")
    ));--> statement-breakpoint
ALTER POLICY "tutor_publicacoes_indexador" ON "tutor_publicacoes" TO "mind_app" USING (current_setting('app.usuario_id', true) = 'sistema'
    and current_setting('app.tutor_indexar_ator', true) = 'tutor'
    and current_setting('app.tutor_indexar_fato', true) =
      case "tutor_publicacoes"."tipo"
        when 'aula' then 'aula.publicada'
        when 'documento' then 'documento_apoio.publicado'
      end
    and nullif(current_setting('app.tutor_indexar_evento', true), '') is not null
    and "tutor_publicacoes"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_indexar_fonte', true)) WITH CHECK (current_setting('app.usuario_id', true) = 'sistema'
    and current_setting('app.tutor_indexar_ator', true) = 'tutor'
    and current_setting('app.tutor_indexar_fato', true) =
      case "tutor_publicacoes"."tipo"
        when 'aula' then 'aula.publicada'
        when 'documento' then 'documento_apoio.publicado'
      end
    and nullif(current_setting('app.tutor_indexar_evento', true), '') is not null
    and "tutor_publicacoes"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_indexar_fonte', true));--> statement-breakpoint
ALTER POLICY "tutor_trechos_indexador" ON "tutor_trechos" TO "mind_app" USING (current_setting('app.usuario_id', true) = 'sistema'
    and current_setting('app.tutor_indexar_ator', true) = 'tutor'
    and current_setting('app.tutor_indexar_fato', true) =
      case "tutor_trechos"."tipo"
        when 'aula' then 'aula.publicada'
        when 'documento' then 'documento_apoio.publicado'
      end
    and nullif(current_setting('app.tutor_indexar_evento', true), '') is not null
    and "tutor_trechos"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_trechos"."fonte_id" = current_setting('app.tutor_indexar_fonte', true)) WITH CHECK (current_setting('app.usuario_id', true) = 'sistema'
    and current_setting('app.tutor_indexar_ator', true) = 'tutor'
    and current_setting('app.tutor_indexar_fato', true) =
      case "tutor_trechos"."tipo"
        when 'aula' then 'aula.publicada'
        when 'documento' then 'documento_apoio.publicado'
      end
    and nullif(current_setting('app.tutor_indexar_evento', true), '') is not null
    and "tutor_trechos"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_trechos"."fonte_id" = current_setting('app.tutor_indexar_fonte', true));