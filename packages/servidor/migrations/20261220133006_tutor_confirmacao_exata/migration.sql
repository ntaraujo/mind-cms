CREATE POLICY "tutor_publicacoes_confirmacao_exata" ON "tutor_publicacoes" AS PERMISSIVE FOR SELECT TO "mind_app" USING (nullif(current_setting('app.empresa_id', true), '') is not null
        and nullif(current_setting('app.usuario_id', true), '') is not null
        and "tutor_publicacoes"."tipo" = 'aula'
        and "tutor_publicacoes"."fonte_id" = current_setting('app.tutor_confirmar_aula', true)
        and "tutor_publicacoes"."versao_id" = current_setting('app.tutor_confirmar_versao', true));