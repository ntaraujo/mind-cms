GRANT USAGE ON SCHEMA public TO mind_dispatcher_vinculo, mind_identidade_vinculo;--> statement-breakpoint
REVOKE UPDATE ON public.obrigacoes_evento FROM mind_app;--> statement-breakpoint
GRANT UPDATE (estado) ON public.obrigacoes_evento TO mind_app;--> statement-breakpoint
GRANT SELECT (evento_id, consumidor, empresa_id, tipo, estado), UPDATE (prova_vinculo) ON public.obrigacoes_evento TO mind_dispatcher_vinculo;--> statement-breakpoint
GRANT SELECT (id, tipo, empresa_id, payload) ON public.eventos_saida TO mind_identidade_vinculo;--> statement-breakpoint
GRANT SELECT ON public.obrigacoes_evento, public.eventos_recebidos TO mind_identidade_vinculo;--> statement-breakpoint
GRANT SELECT (empresa_id, usuario_id, papel) ON public.identidade_membro TO mind_identidade_vinculo;--> statement-breakpoint
GRANT SELECT (id, banido) ON public.identidade_usuario TO mind_identidade_vinculo;--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO mind_identidade_vinculo;--> statement-breakpoint
DO $migration$
DECLARE
  precisa_assumir boolean := NOT pg_catalog.pg_has_role('mind_identidade_vinculo', 'SET');
BEGIN
  IF precisa_assumir THEN
    GRANT mind_identidade_vinculo TO CURRENT_USER WITH INHERIT FALSE GRANTED BY CURRENT_USER;
  END IF;
  EXECUTE $function$
    CREATE FUNCTION public.identidade_vinculo_ativo(evento text, consumidor_fato text, tentativa text)
    RETURNS boolean
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog, pg_temp
    AS $body$
    DECLARE
      evento_anterior CONSTANT text := current_setting('app.vinculo_evento', true);
      consumidor_anterior CONSTANT text := current_setting('app.vinculo_consumidor', true);
      usuario_anterior CONSTANT text := current_setting('app.vinculo_usuario', true);
      empresa text;
      aluno text;
      topico text;
      resumo text;
      esperado text;
      ativo boolean;
    BEGIN
      PERFORM set_config('app.vinculo_evento', evento, true);
      PERFORM set_config('app.vinculo_consumidor', consumidor_fato, true);
      PERFORM set_config('app.vinculo_usuario', '', true);
      SELECT s.empresa_id, s.tipo, o.prova_vinculo,
        CASE WHEN s.tipo = 'configuracao.alterada'
          THEN s.payload #>> '{alvo,alunoId}'
          ELSE s.payload ->> 'usuarioId'
        END
      INTO empresa, topico, resumo, aluno
      FROM public.eventos_saida s
      JOIN public.obrigacoes_evento o ON o.evento_id = s.id AND o.tipo = s.tipo AND o.empresa_id = s.empresa_id
      JOIN public.eventos_recebidos r ON r.id = s.id AND r.tipo = s.tipo AND r.empresa_id = s.empresa_id AND r.consumidor = o.consumidor
      WHERE s.id = evento AND o.consumidor = consumidor_fato
        AND o.estado = 'confirmada'
        AND o.xmin = pg_current_xact_id()::xid AND r.xmin = pg_current_xact_id()::xid
        AND (
          (consumidor_fato = 'progresso' AND s.tipo = 'presenca.registrada')
          OR (consumidor_fato = 'notificacoes' AND s.tipo = 'aula.concluida')
          OR (consumidor_fato = 'recomendacao' AND (
            s.tipo IN ('matricula.criada', 'aula.concluida', 'curso.concluido', 'trilha.concluida', 'sinal.recebido')
            OR (s.tipo = 'configuracao.alterada' AND s.payload #>> '{alvo,camada}' = 'aluno'
              AND s.payload #>> '{alvo,empresaId}' = s.empresa_id
              AND s.payload ->> 'chave' IN ('prioridadeTrilha', 'trilhaObrigatoria'))
          ))
        );
      IF resumo IS NULL OR aluno IS NULL OR tentativa IS NULL THEN
        RAISE EXCEPTION 'Tentativa de vínculo não autorizada' USING ERRCODE = '42501';
      END IF;
      SELECT encode(sha256(convert_to(string_agg(octet_length(convert_to(campo, 'UTF8'))::text || ':' || campo, '' ORDER BY posicao), 'UTF8')), 'hex')
      INTO esperado
      FROM unnest(ARRAY['identidade.vinculoPorFato', evento, consumidor_fato, topico, empresa, aluno, tentativa]) WITH ORDINALITY AS campos(campo, posicao);
      IF esperado IS DISTINCT FROM resumo THEN
        RAISE EXCEPTION 'Tentativa de vínculo não autorizada' USING ERRCODE = '42501';
      END IF;
      PERFORM set_config('app.vinculo_usuario', aluno, true);
      ativo := EXISTS (
        SELECT 1 FROM public.identidade_membro m
        JOIN public.identidade_usuario u ON u.id = m.usuario_id
        WHERE m.empresa_id = empresa AND m.usuario_id = aluno
          AND m.papel = 'aluno' AND u.banido IS DISTINCT FROM true
      );
      PERFORM set_config('app.vinculo_usuario', usuario_anterior, true);
      PERFORM set_config('app.vinculo_consumidor', consumidor_anterior, true);
      PERFORM set_config('app.vinculo_evento', evento_anterior, true);
      RETURN ativo;
    EXCEPTION
      WHEN OTHERS THEN RAISE;
    END;
    $body$
  $function$;
  EXECUTE 'REVOKE ALL ON FUNCTION public.identidade_vinculo_ativo(text, text, text) FROM PUBLIC';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.identidade_vinculo_ativo(text, text, text) TO mind_app';
  EXECUTE 'ALTER FUNCTION public.identidade_vinculo_ativo(text, text, text) OWNER TO mind_identidade_vinculo';
  IF precisa_assumir THEN
    REVOKE mind_identidade_vinculo FROM CURRENT_USER GRANTED BY CURRENT_USER;
  END IF;
END;
$migration$;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM mind_identidade_vinculo;
