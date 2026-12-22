CREATE POLICY "bem_estar_questionario_agregador" ON "bem_estar_questionarios" AS PERMISSIVE FOR SELECT TO "bem_estar_agregador" USING ("bem_estar_questionarios"."empresa_id" = current_setting('app.empresa_id', true));--> statement-breakpoint
DO $migration$
DECLARE
  precisa_assumir CONSTANT boolean := NOT pg_catalog.pg_has_role('bem_estar_agregador', 'SET');
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname = 'bem_estar_agregador'
      AND (rolcanlogin OR rolbypassrls OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication)
  ) OR pg_catalog.pg_has_role('mind_app', 'bem_estar_agregador', 'MEMBER')
    OR pg_catalog.has_schema_privilege('bem_estar_agregador', 'public', 'CREATE')
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_auth_members
      WHERE member = 'bem_estar_agregador'::regrole
        OR (roleid = 'bem_estar_agregador'::regrole AND (inherit_option OR set_option)
          AND member <> current_user::regrole)
    ) THEN
    RAISE EXCEPTION 'Papel agregador incompatível com a leitura restrita' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid IN ('public.bem_estar_questionarios'::regclass, 'public.bem_estar_checkins'::regclass,
      'public.bem_estar_resultados'::regclass, 'public.bem_estar_temas'::regclass)
      AND (NOT relrowsecurity OR NOT relforcerowsecurity
        OR pg_catalog.has_any_column_privilege('bem_estar_agregador', oid, 'SELECT, INSERT, UPDATE, REFERENCES')
        OR pg_catalog.has_table_privilege('bem_estar_agregador', oid, 'DELETE, TRUNCATE, TRIGGER'))
  ) THEN
    RAISE EXCEPTION 'RLS ou privilégios prévios incompatíveis com a agregação' USING ERRCODE = '42501';
  END IF;

  GRANT USAGE ON SCHEMA public TO bem_estar_agregador;
  GRANT SELECT (empresa_id, questionario) ON public.bem_estar_questionarios TO bem_estar_agregador;
  GRANT SELECT (empresa_id, usuario_id, id, jornada_id, respondido_em, momento)
    ON public.bem_estar_checkins TO bem_estar_agregador;
  GRANT SELECT (empresa_id, usuario_id, checkin_id, flow, focus, mastery)
    ON public.bem_estar_resultados TO bem_estar_agregador;
  GRANT SELECT (empresa_id, usuario_id, jornada_id, ocorrido_em, tema)
    ON public.bem_estar_temas TO bem_estar_agregador;

  EXECUTE $function$
    CREATE FUNCTION public.bem_estar_ler_agregados(inicio timestamptz, fim timestamptz, jornada text)
    RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path = pg_catalog, pg_temp
    SET row_security = on
    AS $body$
    DECLARE
      empresa CONSTANT text := nullif(current_setting('app.empresa_id', true), '');
      minimo_pessoas CONSTANT integer := 5;
    BEGIN
      IF current_setting('app.escopo', true) IS DISTINCT FROM 'empresa'
        OR empresa IS NULL OR nullif(current_setting('app.usuario_id', true), '') IS NULL THEN
        RAISE EXCEPTION 'Contexto de empresa necessário' USING ERRCODE = '42501';
      END IF;
      RETURN (
        WITH escalas AS (
          SELECT pergunta->>'pilar' AS pilar,
            min((pergunta #>> '{escala,minimo}')::integer) AS minimo,
            max((pergunta #>> '{escala,maximo}')::integer) AS maximo
          FROM public.bem_estar_questionarios q
          CROSS JOIN LATERAL jsonb_array_elements(q.questionario->'perguntas') AS itens(pergunta)
          WHERE q.empresa_id = empresa
          GROUP BY pergunta->>'pilar'
        ), ultimos AS (
          SELECT DISTINCT ON (c.usuario_id) c.usuario_id, r.flow, r.focus, r.mastery
          FROM public.bem_estar_checkins c
          JOIN public.bem_estar_resultados r
            ON (r.empresa_id, r.usuario_id, r.checkin_id) = (c.empresa_id, c.usuario_id, c.id)
          WHERE c.empresa_id = empresa AND c.respondido_em BETWEEN inicio AND fim
            AND (jornada IS NULL OR c.jornada_id = jornada)
          ORDER BY c.usuario_id, c.respondido_em DESC, (c.momento = 'final') DESC
        ), medias AS (
          SELECT p.pilar, avg(p.valor) AS media, count(DISTINCT u.usuario_id) AS respondentes
          FROM ultimos u
          CROSS JOIN LATERAL (VALUES ('flow', u.flow), ('focus', u.focus), ('mastery', u.mastery)) p(pilar, valor)
          GROUP BY p.pilar
          HAVING count(DISTINCT u.usuario_id) >= minimo_pessoas
        ), temas AS (
          SELECT t.tema, count(DISTINCT t.usuario_id) AS pessoas
          FROM public.bem_estar_temas t
          WHERE t.empresa_id = empresa AND t.ocorrido_em BETWEEN inicio AND fim
            AND (jornada IS NULL OR t.jornada_id = jornada)
          GROUP BY t.tema
          HAVING count(DISTINCT t.usuario_id) >= minimo_pessoas
        )
        SELECT jsonb_build_object(
          'pulso', ARRAY(
            SELECT jsonb_build_object(
              'pilar', e.pilar, 'media', m.media,
              'respondentes', CASE WHEN m.media IS NULL THEN 0 ELSE m.respondentes END,
              'escala', jsonb_build_object('minimo', e.minimo, 'maximo', e.maximo)
            )
            FROM escalas e LEFT JOIN medias m USING (pilar)
            ORDER BY array_position(ARRAY['flow','focus','mastery'], e.pilar)
          ),
          'temas', ARRAY(
            SELECT jsonb_build_object('tema', t.tema, 'pessoas', t.pessoas)
            FROM temas t ORDER BY t.pessoas DESC, t.tema
          )
        )
      );
    END;
    $body$
  $function$;
  REVOKE ALL ON FUNCTION public.bem_estar_ler_agregados(timestamptz, timestamptz, text) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.bem_estar_ler_agregados(timestamptz, timestamptz, text) TO mind_app;
  IF precisa_assumir THEN
    GRANT bem_estar_agregador TO CURRENT_USER WITH INHERIT FALSE GRANTED BY CURRENT_USER;
  END IF;
  GRANT CREATE ON SCHEMA public TO bem_estar_agregador;
  ALTER FUNCTION public.bem_estar_ler_agregados(timestamptz, timestamptz, text) OWNER TO bem_estar_agregador;
  REVOKE CREATE ON SCHEMA public FROM bem_estar_agregador;
  IF precisa_assumir THEN
    REVOKE bem_estar_agregador FROM CURRENT_USER GRANTED BY CURRENT_USER;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    CROSS JOIN LATERAL pg_catalog.aclexplode(p.proacl) a
    WHERE p.oid = 'public.bem_estar_ler_agregados(timestamptz,timestamptz,text)'::regprocedure
      AND a.grantee <> p.proowner
      AND (a.grantee <> 'mind_app'::regrole OR a.is_grantable)
  ) THEN
    RAISE EXCEPTION 'Execução indevida da função de Bem-estar' USING ERRCODE = '42501';
  END IF;
END;
$migration$;
