DO $papeis$
DECLARE
  nome text;
BEGIN
  FOREACH nome IN ARRAY ARRAY['mind_dispatcher_vinculo', 'mind_identidade_vinculo'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = nome) THEN
      BEGIN
        IF nome = 'mind_dispatcher_vinculo' THEN
          CREATE ROLE mind_dispatcher_vinculo LOGIN NOINHERIT NOBYPASSRLS;
        ELSE
          CREATE ROLE mind_identidade_vinculo NOLOGIN NOINHERIT NOBYPASSRLS;
        END IF;
      EXCEPTION
        WHEN duplicate_object OR unique_violation THEN
          IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = nome) THEN
            RAISE;
          END IF;
      END;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_roles r
      WHERE r.rolname = nome
        AND r.rolcanlogin = (nome = 'mind_dispatcher_vinculo')
        AND NOT (r.rolinherit OR r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication)
        AND NOT EXISTS (
          SELECT 1 FROM pg_catalog.pg_auth_members m
          JOIN pg_catalog.pg_roles membro ON membro.oid = m.member
          WHERE m.member = r.oid
            OR (m.roleid = r.oid AND NOT (
              membro.rolname = CURRENT_USER AND membro.rolcreaterole
              AND m.grantor <> m.member AND m.admin_option AND NOT m.inherit_option AND NOT m.set_option
            ))
        )
    ) THEN
      RAISE EXCEPTION 'O papel % tem atributos ou associações incompatíveis com a leitura restrita de vínculo', nome;
    END IF;
  END LOOP;
END;
$papeis$;--> statement-breakpoint
ALTER TABLE "obrigacoes_evento" ADD COLUMN "prova_vinculo" text;--> statement-breakpoint
CREATE POLICY "recibo_ler_vinculo" ON "eventos_recebidos" AS PERMISSIVE FOR SELECT TO "mind_identidade_vinculo" USING ("eventos_recebidos"."empresa_id" = current_setting('app.empresa_id', true) and "eventos_recebidos"."id" = current_setting('app.vinculo_evento', true) and "eventos_recebidos"."consumidor" = current_setting('app.vinculo_consumidor', true));--> statement-breakpoint
CREATE POLICY "saida_vinculo" ON "eventos_saida" AS PERMISSIVE FOR SELECT TO "mind_identidade_vinculo" USING ("eventos_saida"."id" = current_setting('app.vinculo_evento', true) and "eventos_saida"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
CREATE POLICY "membro_vinculo_confirmado" ON "identidade_membro" AS PERMISSIVE FOR SELECT TO "mind_identidade_vinculo" USING ("identidade_membro"."empresa_id" = current_setting('app.empresa_id', true) and "identidade_membro"."usuario_id" = current_setting('app.vinculo_usuario', true) and "identidade_membro"."papel" = 'aluno');--> statement-breakpoint
CREATE POLICY "obrigacao_sem_prova_na_criacao" ON "obrigacoes_evento" AS RESTRICTIVE FOR INSERT TO "mind_app" WITH CHECK ("obrigacoes_evento"."prova_vinculo" is null);--> statement-breakpoint
CREATE POLICY "obrigacao_transicao_unica" ON "obrigacoes_evento" AS RESTRICTIVE FOR UPDATE TO "mind_app" USING ("obrigacoes_evento"."estado" = 'pendente') WITH CHECK ("obrigacoes_evento"."estado" in ('confirmada', 'esgotada'));--> statement-breakpoint
CREATE POLICY "obrigacao_emitir_vinculo" ON "obrigacoes_evento" AS PERMISSIVE FOR ALL TO "mind_dispatcher_vinculo" USING ("obrigacoes_evento"."empresa_id" = current_setting('app.empresa_id', true) and "obrigacoes_evento"."evento_id" = current_setting('app.vinculo_evento', true) and "obrigacoes_evento"."consumidor" = current_setting('app.vinculo_consumidor', true) and "obrigacoes_evento"."estado" = 'pendente');--> statement-breakpoint
CREATE POLICY "obrigacao_ler_vinculo" ON "obrigacoes_evento" AS PERMISSIVE FOR SELECT TO "mind_identidade_vinculo" USING ("obrigacoes_evento"."empresa_id" = current_setting('app.empresa_id', true) and "obrigacoes_evento"."evento_id" = current_setting('app.vinculo_evento', true) and "obrigacoes_evento"."consumidor" = current_setting('app.vinculo_consumidor', true));--> statement-breakpoint
CREATE POLICY "usuario_vinculo_confirmado" ON "identidade_usuario" AS PERMISSIVE FOR SELECT TO "mind_identidade_vinculo" USING ("identidade_usuario"."id" = current_setting('app.vinculo_usuario', true) and exists (select 1 from public.identidade_membro m where m.empresa_id = current_setting('app.empresa_id', true) and m.usuario_id = "identidade_usuario"."id" and m.papel = 'aluno'));
