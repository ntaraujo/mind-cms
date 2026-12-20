CREATE TABLE "eventos_ao_vivo" (
	"empresa_id" text,
	"id" text,
	"titulo" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"duracao_minutos" integer NOT NULL,
	"jornada_id" text NOT NULL,
	"modalidade" text NOT NULL,
	"local" text NOT NULL,
	CONSTRAINT "eventos_ao_vivo_pkey" PRIMARY KEY("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "eventos_ao_vivo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ingressos_ao_vivo" (
	"empresa_id" text,
	"evento_id" text,
	"usuario_id" text,
	"codigo_qr" uuid NOT NULL,
	"credenciado_em" timestamp with time zone,
	CONSTRAINT "ingressos_ao_vivo_pkey" PRIMARY KEY("empresa_id","evento_id","usuario_id"),
	CONSTRAINT "ingresso_codigo_unico_na_empresa" UNIQUE("empresa_id","codigo_qr")
);
--> statement-breakpoint
ALTER TABLE "ingressos_ao_vivo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inscricoes_ao_vivo" (
	"empresa_id" text,
	"evento_id" text,
	"usuario_id" text,
	"confirmado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "inscricoes_ao_vivo_pkey" PRIMARY KEY("empresa_id","evento_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "inscricoes_ao_vivo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "presencas_ao_vivo" (
	"empresa_id" text,
	"sessao_id" text,
	"usuario_id" text,
	"registrada_em" timestamp with time zone NOT NULL,
	"origem" text NOT NULL,
	"duracao_segundos" integer,
	CONSTRAINT "presencas_ao_vivo_pkey" PRIMARY KEY("empresa_id","sessao_id","usuario_id")
);
--> statement-breakpoint
ALTER TABLE "presencas_ao_vivo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sessoes_ao_vivo" (
	"empresa_id" text,
	"id" text,
	"evento_id" text NOT NULL,
	"titulo" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone NOT NULL,
	"modalidade" text NOT NULL,
	"sala" text,
	"link" text,
	"jornada_id" text NOT NULL,
	"curso_id" text NOT NULL,
	"aula_id" text NOT NULL,
	"gravacao_id" text,
	CONSTRAINT "sessoes_ao_vivo_pkey" PRIMARY KEY("empresa_id","id"),
	CONSTRAINT "sessao_janela_valida" CHECK ("inicio" < "fim"),
	CONSTRAINT "sessao_meios_da_modalidade" CHECK ((
    ("modalidade" = 'online' and "sala" is null and "link" is not null) or
    ("modalidade" = 'presencial' and "sala" is not null and "link" is null) or
    ("modalidade" = 'hibrido' and "sala" is not null and "link" is not null)
  ))
);
--> statement-breakpoint
ALTER TABLE "sessoes_ao_vivo" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "ev_ao_vivo_por_agenda" ON "eventos_ao_vivo" ("empresa_id","inicio","id");--> statement-breakpoint
CREATE INDEX "presencas_por_titular" ON "presencas_ao_vivo" ("empresa_id","usuario_id","registrada_em");--> statement-breakpoint
CREATE INDEX "sessoes_por_evento_e_inicio" ON "sessoes_ao_vivo" ("empresa_id","evento_id","inicio","id");--> statement-breakpoint
ALTER TABLE "ingressos_ao_vivo" ADD CONSTRAINT "ingresso_da_inscricao" FOREIGN KEY ("empresa_id","evento_id","usuario_id") REFERENCES "inscricoes_ao_vivo"("empresa_id","evento_id","usuario_id");--> statement-breakpoint
ALTER TABLE "inscricoes_ao_vivo" ADD CONSTRAINT "inscricao_do_evento" FOREIGN KEY ("empresa_id","evento_id") REFERENCES "eventos_ao_vivo"("empresa_id","id");--> statement-breakpoint
ALTER TABLE "presencas_ao_vivo" ADD CONSTRAINT "presenca_da_sessao" FOREIGN KEY ("empresa_id","sessao_id") REFERENCES "sessoes_ao_vivo"("empresa_id","id");--> statement-breakpoint
ALTER TABLE "sessoes_ao_vivo" ADD CONSTRAINT "sessao_do_evento" FOREIGN KEY ("empresa_id","evento_id") REFERENCES "eventos_ao_vivo"("empresa_id","id");--> statement-breakpoint
CREATE POLICY "eventos_ao_vivo_por_empresa" ON "eventos_ao_vivo" AS PERMISSIVE FOR ALL TO "mind_app" USING ("eventos_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("eventos_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "ingressos_ao_vivo_por_empresa" ON "ingressos_ao_vivo" AS PERMISSIVE FOR ALL TO "mind_app" USING ("ingressos_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("ingressos_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "inscricoes_ao_vivo_por_empresa" ON "inscricoes_ao_vivo" AS PERMISSIVE FOR ALL TO "mind_app" USING ("inscricoes_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("inscricoes_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "presencas_ao_vivo_por_empresa" ON "presencas_ao_vivo" AS PERMISSIVE FOR ALL TO "mind_app" USING ("presencas_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("presencas_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "sessoes_ao_vivo_por_empresa" ON "sessoes_ao_vivo" AS PERMISSIVE FOR ALL TO "mind_app" USING ("sessoes_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true)) WITH CHECK ("sessoes_ao_vivo"."empresa_id" = current_setting('app.empresa_id', true));