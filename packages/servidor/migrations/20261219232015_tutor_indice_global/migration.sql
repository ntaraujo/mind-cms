ALTER TABLE "tutor_publicacoes" ADD COLUMN "versao_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "tutor_trechos" ADD COLUMN "versao_id" text NOT NULL;--> statement-breakpoint
ALTER POLICY "tutor_publicacoes_indexador" ON "tutor_publicacoes" TO "mind_app" USING (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_publicacoes"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_indexar_fonte', true)) WITH CHECK (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_publicacoes"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_indexar_fonte', true));--> statement-breakpoint
ALTER POLICY "tutor_trechos_autorizados" ON "tutor_trechos" TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null and
        nullif(current_setting('app.usuario_id', true), '') is not null and
        (
          ("tutor_trechos"."tipo" = 'documento' and "tutor_trechos"."curso_id" is null and
           nullif(current_setting('app.tutor_documentos_autorizados', true), '')::jsonb ->> "tutor_trechos"."fonte_id" = "tutor_trechos"."versao_id")
          or
          ("tutor_trechos"."tipo" = 'aula' and "tutor_trechos"."curso_id" is not null and
           nullif(current_setting('app.tutor_aulas_autorizadas', true), '')::jsonb -> "tutor_trechos"."fonte_id"
             = jsonb_build_array("tutor_trechos"."versao_id", "tutor_trechos"."curso_id"))
        ));--> statement-breakpoint
ALTER POLICY "tutor_trechos_indexador" ON "tutor_trechos" TO "mind_app" USING (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_trechos"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_trechos"."fonte_id" = current_setting('app.tutor_indexar_fonte', true)) WITH CHECK (current_setting('app.usuario_id', true) = 'sistema'
    and "tutor_trechos"."tipo" = current_setting('app.tutor_indexar_tipo', true)
    and "tutor_trechos"."fonte_id" = current_setting('app.tutor_indexar_fonte', true));--> statement-breakpoint
ALTER TABLE "tutor_trechos" DROP CONSTRAINT "tutor_trechos_publicacao_fk";--> statement-breakpoint
ALTER TABLE "tutor_publicacoes" DROP COLUMN "empresa_id";--> statement-breakpoint
ALTER TABLE "tutor_trechos" DROP COLUMN "empresa_id";--> statement-breakpoint
ALTER TABLE "tutor_publicacoes" ADD PRIMARY KEY ("tipo","fonte_id");--> statement-breakpoint
ALTER TABLE "tutor_trechos" ADD PRIMARY KEY ("tipo","fonte_id","ordem");--> statement-breakpoint
ALTER TABLE "tutor_trechos" ADD CONSTRAINT "tutor_trechos_publicacao_fk" FOREIGN KEY ("tipo","fonte_id") REFERENCES "tutor_publicacoes"("tipo","fonte_id") ON DELETE CASCADE;
