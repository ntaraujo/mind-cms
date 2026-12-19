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
	"empresa_id" text,
	"tipo" text,
	"fonte_id" text,
	"evento_id" text NOT NULL,
	"publicada_em" timestamp with time zone NOT NULL,
	CONSTRAINT "tutor_publicacoes_pkey" PRIMARY KEY("empresa_id","tipo","fonte_id")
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
	"empresa_id" text,
	"tipo" text,
	"fonte_id" text,
	"ordem" integer,
	"curso_id" text,
	"fonte" jsonb NOT NULL,
	"vetor" vector(1024) NOT NULL,
	CONSTRAINT "tutor_trechos_pkey" PRIMARY KEY("empresa_id","tipo","fonte_id","ordem")
);
--> statement-breakpoint
ALTER TABLE "tutor_trechos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "tutor_conversas_retencao" ON "tutor_conversas" ("empresa_id","usuario_id","expira_em");--> statement-breakpoint
CREATE INDEX "tutor_respostas_conversa" ON "tutor_respostas" ("empresa_id","usuario_id","conversa_id");--> statement-breakpoint
CREATE INDEX "tutor_trechos_vetor" ON "tutor_trechos" USING hnsw ("vetor" vector_cosine_ops);--> statement-breakpoint
ALTER TABLE "tutor_avaliacoes" ADD CONSTRAINT "tutor_avaliacoes_resposta_fk" FOREIGN KEY ("empresa_id","usuario_id","resposta_id") REFERENCES "tutor_respostas"("empresa_id","usuario_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_respostas" ADD CONSTRAINT "tutor_respostas_conversa_fk" FOREIGN KEY ("empresa_id","usuario_id","conversa_id") REFERENCES "tutor_conversas"("empresa_id","usuario_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_trechos" ADD CONSTRAINT "tutor_trechos_publicacao_fk" FOREIGN KEY ("empresa_id","tipo","fonte_id") REFERENCES "tutor_publicacoes"("empresa_id","tipo","fonte_id") ON DELETE CASCADE;--> statement-breakpoint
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
CREATE POLICY "tutor_conversas_criacao" ON "tutor_conversas" AS PERMISSIVE FOR INSERT TO "mind_app" WITH CHECK ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_conversas"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "tutor_conversas_exclusao" ON "tutor_conversas" AS PERMISSIVE FOR DELETE TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and "tutor_conversas"."usuario_id" = current_setting('app.usuario_id', true));--> statement-breakpoint
CREATE POLICY "tutor_publicacoes_indexador" ON "tutor_publicacoes" AS PERMISSIVE FOR ALL TO "mind_app" USING ("tutor_publicacoes"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema') WITH CHECK ("tutor_publicacoes"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema');--> statement-breakpoint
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
CREATE POLICY "tutor_trechos_autorizados" ON "tutor_trechos" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("tutor_trechos"."empresa_id" = current_setting('app.empresa_id', true) and (
        ("tutor_trechos"."tipo" = 'documento' and "tutor_trechos"."curso_id" is null) or
        ("tutor_trechos"."tipo" = 'aula' and
         nullif(current_setting('app.tutor_cursos_autorizados', true), '')::jsonb ? "tutor_trechos"."curso_id")
      ));--> statement-breakpoint
CREATE POLICY "tutor_trechos_indexador" ON "tutor_trechos" AS PERMISSIVE FOR ALL TO "mind_app" USING ("tutor_trechos"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema') WITH CHECK ("tutor_trechos"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema');