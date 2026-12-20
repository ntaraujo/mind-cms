Módulo documentado em [docs/modulos/integracoes.md](../../../../docs/modulos/integracoes.md).

## Fronteiras do módulo

- O cadastro, a seleção de tópicos, a remoção e o histórico usam as mesmas rotas públicas para sessão de admin e chave com o escopo pertinente. O identificador da empresa vem da credencial, nunca do corpo. `receberSinal` exige chave com escopo de sinais, registra a origem pelo ID público da chave e grava o evento na mesma transação.
- O catálogo de tópicos fica no contrato; o consumidor seleciona apenas os campos de saída previstos. Reflexão e check-in saem apenas como ocorrência. Não existe exportação individual do Tutor.
- O fato da entrega é único por empresa, evento e destino. A fila de domínio existente recebe uma mensagem discriminada por entrega, só com os IDs; o consumidor lê o fato pelo contexto da empresa e fecha a tentativa. A notificação da fila pertence ao passo pós-commit. Retransmissões mantêm o ID do evento para idempotência no recebedor. Uma falha em destino não bloqueia outro.
- O transporte assina os bytes enviados com HMAC-SHA256; envia `X-Mind-Evento-Id` e `X-Mind-Assinatura: sha256=<hex>`. O resolvedor de chave é obrigatório e não retorna uma chave para destinos não autorizados. Não há seguimento de redirecionamentos, segredo em tabela nem exposição na UI.

## O que este rascunho não liga

O consumidor compartilhado exerce `ack()` ou `retry()` em cada mensagem; os reenvios e a transferência para a DLQ pertencem ao mecanismo nativo do Cloudflare. A ligação deve usar o mesmo recurso FilaEventos, um item por invocação (`batchSize: 1`) e a DLQ compartilhada existente, nunca uma fila por destino. **Não** há vínculo Cloudflare/DLQ no Worker implantado nem resolução de chaves por destino em produção. O mecanismo de provisionamento/handoff entre ambiente e destinatário aguarda decisão do coordenador. O catálogo atual não traz duração assistida na conclusão de aula, nem projeção de temas agregados consentidos do Tutor; essas saídas não são simuladas.
