CREATE ROLE "bem_estar_agregador";--> statement-breakpoint
CREATE TABLE "progresso_aulas" (
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"matricula_id" text NOT NULL,
	"situacao" text NOT NULL,
	"posicao_segundos" double precision NOT NULL,
	"trechos" jsonb NOT NULL,
	"iniciada_em" timestamp with time zone NOT NULL,
	"atualizada_em" timestamp with time zone NOT NULL,
	"concluida_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "progresso_aulas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "progresso_certificados" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"tipo" text NOT NULL,
	"curso_id" text,
	"jornada_id" text,
	"codigo_selo" text NOT NULL,
	"titulo" text NOT NULL,
	"pessoa" text NOT NULL,
	"emitido_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "progresso_certificados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "progresso_matriculas" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"jornada_id" text NOT NULL,
	"criada_em" timestamp with time zone NOT NULL,
	"concluida_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "progresso_matriculas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "progresso_metas" (
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"aulas_por_semana" integer NOT NULL,
	"atualizada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "progresso_metas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "progresso_reflexoes" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"pergunta" text NOT NULL,
	"texto_mascarado" text NOT NULL,
	"enviada_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "progresso_reflexoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_perfis" (
	"empresa_id" text,
	"usuario_id" text,
	"respondido_em" timestamp with time zone NOT NULL,
	"perfil" jsonb NOT NULL,
	CONSTRAINT "recomendacao_perfis_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_perfis" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_regras" (
	"empresa_id" text,
	"id" text,
	"ordem" integer NOT NULL,
	"regra" jsonb NOT NULL,
	CONSTRAINT "recomendacao_regras_pkey" PRIMARY KEY("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_regras" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_sinais" (
	"id" text PRIMARY KEY,
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"ocorrido_em" timestamp with time zone NOT NULL,
	"valido_ate" timestamp with time zone,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recomendacao_sinais" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recomendacao_calculadas" (
	"empresa_id" text,
	"usuario_id" text,
	"calculada_em" timestamp with time zone NOT NULL,
	"decisao" jsonb,
	CONSTRAINT "recomendacao_calculadas_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "recomendacao_calculadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
	CONSTRAINT "bem_estar_checkin_titular_id" UNIQUE("empresa_id","usuario_id","id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_checkins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_conclusoes" (
	"empresa_id" text,
	"usuario_id" text,
	"jornada_id" text NOT NULL,
	"evento_id" text,
	"concluida_em" timestamp with time zone NOT NULL,
	CONSTRAINT "bem_estar_conclusoes_pkey" PRIMARY KEY("empresa_id","usuario_id","evento_id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_conclusoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_questionarios" (
	"empresa_id" text CONSTRAINT "bem_estar_questionario_ativo_empresa" UNIQUE,
	"id" text,
	"questionario" jsonb NOT NULL,
	CONSTRAINT "bem_estar_questionarios_pkey" PRIMARY KEY("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_questionarios" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_resultados" (
	"checkin_id" text,
	"empresa_id" text,
	"usuario_id" text,
	"flow" double precision NOT NULL,
	"focus" double precision NOT NULL,
	"mastery" double precision NOT NULL,
	CONSTRAINT "bem_estar_resultados_pkey" PRIMARY KEY("empresa_id","usuario_id","checkin_id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_resultados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bem_estar_temas" (
	"reflexao_id" text,
	"empresa_id" text,
	"usuario_id" text,
	"jornada_id" text NOT NULL,
	"tema" text NOT NULL,
	"ocorrido_em" timestamp with time zone NOT NULL,
	CONSTRAINT "bem_estar_temas_pkey" PRIMARY KEY("empresa_id","usuario_id","reflexao_id")
);
--> statement-breakpoint
ALTER TABLE "bem_estar_temas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notificacao_agendas_processadas" (
	"empresa_id" text,
	"evento_id" text,
	CONSTRAINT "notificacao_agendas_processadas_pkey" PRIMARY KEY("empresa_id","evento_id")
);
--> statement-breakpoint
ALTER TABLE "notificacao_agendas_processadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
CREATE TABLE "notificacao_fatos_processados" (
	"empresa_id" text,
	"usuario_id" text,
	"evento_id" text,
	CONSTRAINT "notificacao_fatos_processados_pkey" PRIMARY KEY("empresa_id","usuario_id","evento_id")
);
--> statement-breakpoint
ALTER TABLE "notificacao_fatos_processados" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notificacao_enviadas" (
	"empresa_id" text NOT NULL,
	"usuario_id" text NOT NULL,
	"id" text PRIMARY KEY,
	"sequencia" bigint NOT NULL,
	"evento_origem" text NOT NULL,
	"encontro" text,
	"dados" jsonb NOT NULL,
	"planejamento_push" jsonb NOT NULL,
	"lida_em" timestamp with time zone,
	"acao_concluida" boolean DEFAULT false NOT NULL,
	CONSTRAINT "notificacao_por_fato_e_dono" UNIQUE("empresa_id","usuario_id","evento_origem")
);
--> statement-breakpoint
ALTER TABLE "notificacao_enviadas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notificacao_preferencias" (
	"empresa_id" text,
	"usuario_id" text,
	"sequencia" bigint DEFAULT 0 NOT NULL,
	"preferencias" jsonb NOT NULL,
	CONSTRAINT "notificacao_preferencias_pkey" PRIMARY KEY("empresa_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "notificacao_preferencias" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tutor_avaliacoes" (
	"empresa_id" text,
	"usuario_id" text,
	"resposta_id" text,
	"avaliacao" text NOT NULL,
	CONSTRAINT "tutor_avaliacoes_pkey" PRIMARY KEY("empresa_id","usuario_id","resposta_id")
);
--> statement-breakpoint
ALTER TABLE "tutor_avaliacoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tutor_conversas" (
	"empresa_id" text,
	"usuario_id" text,
	"id" text,
	"criada_em" timestamp with time zone NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	CONSTRAINT "tutor_conversas_pkey" PRIMARY KEY("empresa_id","usuario_id","id")
);
--> statement-breakpoint
ALTER TABLE "tutor_conversas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tutor_publicacoes" (
	"tipo" text,
	"fonte_id" text,
	"versao_id" text NOT NULL,
	"transcricao" text NOT NULL,
	CONSTRAINT "tutor_publicacoes_pkey" PRIMARY KEY("tipo","fonte_id")
);
--> statement-breakpoint
ALTER TABLE "tutor_publicacoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tutor_respostas" (
	"empresa_id" text,
	"usuario_id" text,
	"id" text,
	"conversa_id" text NOT NULL,
	"pergunta" text NOT NULL,
	"trechos" jsonb NOT NULL,
	"desfecho" text NOT NULL,
	"respondida_em" timestamp with time zone NOT NULL,
	CONSTRAINT "tutor_respostas_pkey" PRIMARY KEY("empresa_id","usuario_id","id")
);
--> statement-breakpoint
ALTER TABLE "tutor_respostas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tutor_trechos" (
	"tipo" text,
	"fonte_id" text,
	"versao_id" text NOT NULL,
	"ordem" integer,
	"curso_id" text,
	"fonte" jsonb NOT NULL,
	"vetor" vector(1024) NOT NULL,
	CONSTRAINT "tutor_trechos_pkey" PRIMARY KEY("tipo","fonte_id","ordem")
);
--> statement-breakpoint
ALTER TABLE "tutor_trechos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_aula_titular" ON "progresso_aulas" ("empresa_id","usuario_id","aula_id");--> statement-breakpoint
CREATE INDEX "progresso_aula_matricula" ON "progresso_aulas" ("matricula_id");--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_certificado_selo" ON "progresso_certificados" ("codigo_selo");--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_certificado_curso" ON "progresso_certificados" ("empresa_id","usuario_id","curso_id");--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_certificado_jornada" ON "progresso_certificados" ("empresa_id","usuario_id","jornada_id");--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_matricula_titular_curso" ON "progresso_matriculas" ("empresa_id","usuario_id","curso_id");--> statement-breakpoint
CREATE UNIQUE INDEX "progresso_meta_titular" ON "progresso_metas" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE INDEX "progresso_reflexoes_titular" ON "progresso_reflexoes" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE INDEX "recomendacao_regras_ordem_idx" ON "recomendacao_regras" ("empresa_id","ordem");--> statement-breakpoint
CREATE INDEX "recomendacao_sinais_usuario_validade_idx" ON "recomendacao_sinais" ("empresa_id","usuario_id","valido_ate");--> statement-breakpoint
CREATE INDEX "bem_estar_checkin_titular" ON "bem_estar_checkins" ("empresa_id","usuario_id");--> statement-breakpoint
CREATE INDEX "bem_estar_temas_periodo" ON "bem_estar_temas" ("empresa_id","ocorrido_em","jornada_id");--> statement-breakpoint
CREATE INDEX "notificacao_caixa_por_dono" ON "notificacao_enviadas" ("empresa_id","usuario_id","sequencia");--> statement-breakpoint
CREATE INDEX "notificacao_encontro_por_dono" ON "notificacao_enviadas" ("empresa_id","usuario_id","encontro");--> statement-breakpoint
CREATE INDEX "tutor_conversas_retencao" ON "tutor_conversas" ("empresa_id","usuario_id","expira_em");--> statement-breakpoint
CREATE INDEX "tutor_respostas_conversa" ON "tutor_respostas" ("empresa_id","usuario_id","conversa_id");--> statement-breakpoint
CREATE INDEX "tutor_trechos_vetor" ON "tutor_trechos" USING hnsw ("vetor" vector_cosine_ops);--> statement-breakpoint
ALTER TABLE "progresso_aulas" ADD CONSTRAINT "progresso_aulas_matricula_id_progresso_matriculas_id_fkey" FOREIGN KEY ("matricula_id") REFERENCES "progresso_matriculas"("id");--> statement-breakpoint
ALTER TABLE "bem_estar_checkins" ADD CONSTRAINT "bem_estar_checkins_DB0AIwIMoI6z_fkey" FOREIGN KEY ("empresa_id","questionario_id") REFERENCES "bem_estar_questionarios"("empresa_id","id");--> statement-breakpoint
ALTER TABLE "bem_estar_resultados" ADD CONSTRAINT "bem_estar_resultados_K7fEiS2zjKqD_fkey" FOREIGN KEY ("empresa_id","usuario_id","checkin_id") REFERENCES "bem_estar_checkins"("empresa_id","usuario_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_avaliacoes" ADD CONSTRAINT "tutor_avaliacoes_resposta_fk" FOREIGN KEY ("empresa_id","usuario_id","resposta_id") REFERENCES "tutor_respostas"("empresa_id","usuario_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_respostas" ADD CONSTRAINT "tutor_respostas_conversa_fk" FOREIGN KEY ("empresa_id","usuario_id","conversa_id") REFERENCES "tutor_conversas"("empresa_id","usuario_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_trechos" ADD CONSTRAINT "tutor_trechos_publicacao_fk" FOREIGN KEY ("tipo","fonte_id") REFERENCES "tutor_publicacoes"("tipo","fonte_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE POLICY "progresso_aulas_titular" ON "progresso_aulas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_aulas"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa') WITH CHECK ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_aulas"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa');--> statement-breakpoint
CREATE POLICY "progresso_aulas_admin" ON "progresso_aulas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.escopo', true) = concat('progresso-admin:', "progresso_aulas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_aulas_presenca_leitura" ON "progresso_aulas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_aulas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_aulas_presenca_insercao" ON "progresso_aulas" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_aulas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_aulas_presenca_atualizacao" ON "progresso_aulas" AS PERMISSIVE FOR UPDATE TO "mind_app" USING ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_aulas"."usuario_id")) WITH CHECK ("progresso_aulas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_aulas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_certificados_titular" ON "progresso_certificados" AS PERMISSIVE FOR ALL TO "mind_app" USING ("progresso_certificados"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_certificados"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa') WITH CHECK ("progresso_certificados"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_certificados"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa');--> statement-breakpoint
CREATE POLICY "progresso_certificados_selo" ON "progresso_certificados" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("progresso_certificados"."codigo_selo" = current_setting('app.codigo_selo', true));--> statement-breakpoint
CREATE POLICY "progresso_certificados_presenca_leitura" ON "progresso_certificados" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("progresso_certificados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_certificados"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_certificados_presenca_insercao" ON "progresso_certificados" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("progresso_certificados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_certificados"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_certificados_presenca_atualizacao" ON "progresso_certificados" AS PERMISSIVE FOR UPDATE TO "mind_app" USING ("progresso_certificados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_certificados"."usuario_id")) WITH CHECK ("progresso_certificados"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_certificados"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_matriculas_titular" ON "progresso_matriculas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_matriculas"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa') WITH CHECK ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_matriculas"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa');--> statement-breakpoint
CREATE POLICY "progresso_matriculas_admin" ON "progresso_matriculas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.escopo', true) = concat('progresso-admin:', "progresso_matriculas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_matriculas_presenca_leitura" ON "progresso_matriculas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_matriculas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_matriculas_presenca_insercao" ON "progresso_matriculas" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_matriculas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_matriculas_presenca_atualizacao" ON "progresso_matriculas" AS PERMISSIVE FOR UPDATE TO "mind_app" USING ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_matriculas"."usuario_id")) WITH CHECK ("progresso_matriculas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema' and current_setting('app.escopo', true) = concat('progresso-presenca:', "progresso_matriculas"."usuario_id"));--> statement-breakpoint
CREATE POLICY "progresso_metas_titular" ON "progresso_metas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("progresso_metas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_metas"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa') WITH CHECK ("progresso_metas"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_metas"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa');--> statement-breakpoint
CREATE POLICY "progresso_reflexoes_titular" ON "progresso_reflexoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("progresso_reflexoes"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_reflexoes"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa') WITH CHECK ("progresso_reflexoes"."empresa_id" = current_setting('app.empresa_id', true) and "progresso_reflexoes"."usuario_id" = current_setting('app.usuario_id', true) and current_setting('app.escopo', true) = 'empresa');--> statement-breakpoint
CREATE POLICY "recomendacao_perfis_empresa" ON "recomendacao_perfis" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_perfis"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_perfis"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "recomendacao_regras_empresa" ON "recomendacao_regras" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_regras"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_regras"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "recomendacao_sinais_empresa" ON "recomendacao_sinais" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_sinais"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_sinais"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "recomendacao_calculadas_empresa" ON "recomendacao_calculadas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("recomendacao_calculadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '')) WITH CHECK ("recomendacao_calculadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), ''));--> statement-breakpoint
CREATE POLICY "bem_estar_checkin_titular" ON "bem_estar_checkins" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_checkins"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_checkins"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("bem_estar_checkins"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_checkins"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_checkin_agregador" ON "bem_estar_checkins" AS PERMISSIVE FOR SELECT TO "bem_estar_agregador" USING ("bem_estar_checkins"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_conclusao_titular" ON "bem_estar_conclusoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_conclusoes"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_conclusoes"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("bem_estar_conclusoes"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_conclusoes"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_questionario_empresa" ON "bem_estar_questionarios" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("bem_estar_questionarios"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_resultados_titular" ON "bem_estar_resultados" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_resultados"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_resultados"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("bem_estar_resultados"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_resultados"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_resultados_agregador" ON "bem_estar_resultados" AS PERMISSIVE FOR SELECT TO "bem_estar_agregador" USING ("bem_estar_resultados"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_temas_titular" ON "bem_estar_temas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_temas"."usuario_id" = current_setting('app.usuario_id', true)) WITH CHECK ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true) and "bem_estar_temas"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "bem_estar_temas_agregador" ON "bem_estar_temas" AS PERMISSIVE FOR SELECT TO "bem_estar_agregador" USING ("bem_estar_temas"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "notificacao_agenda_processada_sistema" ON "notificacao_agendas_processadas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_agendas_processadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') = 'sistema') WITH CHECK ("notificacao_agendas_processadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') = 'sistema');--> statement-breakpoint
CREATE POLICY "notificacao_aparelho_dono" ON "notificacao_aparelhos" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_aparelhos"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_aparelhos"."usuario_id", 'sistema')) WITH CHECK ("notificacao_aparelhos"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_aparelhos"."usuario_id", 'sistema'));--> statement-breakpoint
CREATE POLICY "notificacao_encontro_confirmado_dono" ON "notificacao_encontros_confirmados" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_encontros_confirmados"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_encontros_confirmados"."usuario_id", 'sistema')) WITH CHECK ("notificacao_encontros_confirmados"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_encontros_confirmados"."usuario_id", 'sistema'));--> statement-breakpoint
CREATE POLICY "notificacao_fato_processado_dono" ON "notificacao_fatos_processados" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_fatos_processados"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_fatos_processados"."usuario_id", 'sistema')) WITH CHECK ("notificacao_fatos_processados"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_fatos_processados"."usuario_id", 'sistema'));--> statement-breakpoint
CREATE POLICY "notificacao_enviada_dono" ON "notificacao_enviadas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_enviadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_enviadas"."usuario_id", 'sistema')) WITH CHECK ("notificacao_enviadas"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_enviadas"."usuario_id", 'sistema'));--> statement-breakpoint
CREATE POLICY "notificacao_preferencia_dono" ON "notificacao_preferencias" AS PERMISSIVE FOR ALL TO "mind_app" USING ("notificacao_preferencias"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_preferencias"."usuario_id", 'sistema')) WITH CHECK ("notificacao_preferencias"."empresa_id" = nullif(current_setting('app.empresa_id', true), '') and nullif(current_setting('app.usuario_id', true), '') in ("notificacao_preferencias"."usuario_id", 'sistema'));--> statement-breakpoint
CREATE POLICY "tutor_avaliacoes_resposta_visivel" ON "tutor_avaliacoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("tutor_avaliacoes"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_avaliacoes"."usuario_id" = current_setting('app.usuario_id', true) and exists (
      select 1 from "tutor_respostas"
      where "tutor_respostas"."empresa_id" = "tutor_avaliacoes"."empresa_id"
        and "tutor_respostas"."usuario_id" = "tutor_avaliacoes"."usuario_id"
        and "tutor_respostas"."id" = "tutor_avaliacoes"."resposta_id"
    )) WITH CHECK ("tutor_avaliacoes"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_avaliacoes"."usuario_id" = current_setting('app.usuario_id', true) and exists (
      select 1 from "tutor_respostas"
      where "tutor_respostas"."empresa_id" = "tutor_avaliacoes"."empresa_id"
        and "tutor_respostas"."usuario_id" = "tutor_avaliacoes"."usuario_id"
        and "tutor_respostas"."id" = "tutor_avaliacoes"."resposta_id"
    ));--> statement-breakpoint
CREATE POLICY "tutor_conversas_leitura" ON "tutor_conversas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_conversas"."usuario_id" = current_setting('app.usuario_id', true) and "tutor_conversas"."expira_em" > now());--> statement-breakpoint
CREATE POLICY "tutor_conversas_alarme_leitura" ON "tutor_conversas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema'
      and "tutor_conversas"."usuario_id" = current_setting('app.tutor_expirar_usuario', true)
      and "tutor_conversas"."id" = current_setting('app.tutor_expirar_conversa', true)
      and "tutor_conversas"."expira_em" = nullif(current_setting('app.tutor_expirar_prazo', true), '')::timestamptz);--> statement-breakpoint
CREATE POLICY "tutor_conversas_alarme_exclusao" ON "tutor_conversas" AS PERMISSIVE FOR DELETE TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema'
      and "tutor_conversas"."usuario_id" = current_setting('app.tutor_expirar_usuario', true)
      and "tutor_conversas"."id" = current_setting('app.tutor_expirar_conversa', true)
      and "tutor_conversas"."expira_em" = nullif(current_setting('app.tutor_expirar_prazo', true), '')::timestamptz);--> statement-breakpoint
CREATE POLICY "tutor_conversas_criacao" ON "tutor_conversas" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_conversas"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "tutor_conversas_exclusao" ON "tutor_conversas" AS PERMISSIVE FOR DELETE TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_conversas"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "tutor_publicacoes_indexador" ON "tutor_publicacoes" AS PERMISSIVE FOR ALL TO "mind_app" USING (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_publicacoes"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_indexar_fonte', true)) WITH CHECK (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_publicacoes"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_indexar_fonte', true));--> statement-breakpoint
CREATE POLICY "tutor_publicacoes_confirmacao_exata" ON "tutor_publicacoes" AS PERMISSIVE FOR SELECT TO "mind_app" USING (current_setting('app.escopo', true) = 'tutor-confirmacao-plataforma'
        and nullif(current_setting('app.empresa_id', true), '') is not null
        and nullif(current_setting('app.usuario_id', true), '') is not null
        and "tutor_publicacoes"."tipo" = 'aula'
        and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_confirmar_aula', true)
        and "tutor_publicacoes"."versao_id" = current_setting('app.tutor_confirmar_versao', true));--> statement-breakpoint
CREATE POLICY "tutor_respostas_conversa_vigente" ON "tutor_respostas" AS PERMISSIVE FOR ALL TO "mind_app" USING ("tutor_respostas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_respostas"."usuario_id" = current_setting('app.usuario_id', true) and exists (
      select 1 from "tutor_conversas"
      where "tutor_conversas"."empresa_id" = "tutor_respostas"."empresa_id"
        and "tutor_conversas"."usuario_id" = "tutor_respostas"."usuario_id"
        and "tutor_conversas"."id" = "tutor_respostas"."conversa_id"
    )) WITH CHECK ("tutor_respostas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_respostas"."usuario_id" = current_setting('app.usuario_id', true) and exists (
      select 1 from "tutor_conversas"
      where "tutor_conversas"."empresa_id" = "tutor_respostas"."empresa_id"
        and "tutor_conversas"."usuario_id" = "tutor_respostas"."usuario_id"
        and "tutor_conversas"."id" = "tutor_respostas"."conversa_id"
    ));--> statement-breakpoint
CREATE POLICY "tutor_trechos_autorizados" ON "tutor_trechos" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and
        nullif(current_setting('app.usuario_id', true), '') is not null and
        (
          ("tutor_trechos"."tipo" = 'documento' and "tutor_trechos"."curso_id" is null and
           nullif(current_setting('app.tutor_documentos_autorizados', true), '')::jsonb ->> "tutor_trechos"."fonte_id" = "tutor_trechos"."versao_id")
          or
          ("tutor_trechos"."tipo" = 'aula' and "tutor_trechos"."curso_id" is not null and
           nullif(current_setting('app.tutor_aulas_autorizadas', true), '')::jsonb -> "tutor_trechos"."fonte_id"
             = jsonb_build_array("tutor_trechos"."versao_id", "tutor_trechos"."curso_id"))
        ));--> statement-breakpoint
CREATE POLICY "tutor_trechos_indexador" ON "tutor_trechos" AS PERMISSIVE FOR ALL TO "mind_app" USING (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_trechos"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_trechos"."fonte_id" = current_setting('app.tutor_indexar_fonte', true)) WITH CHECK (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_trechos"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_trechos"."fonte_id" = current_setting('app.tutor_indexar_fonte', true));