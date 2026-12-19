CREATE POLICY "tutor_conversas_alarme_leitura" ON "tutor_conversas" AS PERMISSIVE FOR SELECT TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema'
      and "tutor_conversas"."usuario_id" = current_setting('app.tutor_expirar_usuario', true)
      and "tutor_conversas"."id" = current_setting('app.tutor_expirar_conversa', true)
      and "tutor_conversas"."expira_em" = nullif(current_setting('app.tutor_expirar_prazo', true), '')::timestamptz);--> statement-breakpoint
CREATE POLICY "tutor_conversas_alarme_exclusao" ON "tutor_conversas" AS PERMISSIVE FOR DELETE TO "mind_app" USING ("tutor_conversas"."empresa_id" = current_setting('app.empresa_id', true) and current_setting('app.usuario_id', true) = 'sistema'
      and "tutor_conversas"."usuario_id" = current_setting('app.tutor_expirar_usuario', true)
      and "tutor_conversas"."id" = current_setting('app.tutor_expirar_conversa', true)
      and "tutor_conversas"."expira_em" = nullif(current_setting('app.tutor_expirar_prazo', true), '')::timestamptz);