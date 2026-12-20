Módulo documentado em [docs/modulos/integracoes.md](../../../../docs/modulos/integracoes.md).

## Fronteiras do módulo

- Cadastrar e rotacionar segredo exigem sessão admin. Listagem, seleção de tópicos, remoção e histórico usam as mesmas rotas públicas para sessão admin e chave com o escopo pertinente. O identificador da empresa vem da credencial, nunca do corpo. `receberSinal` exige chave com escopo de sinais, registra a origem pelo ID público da chave e grava o evento na mesma transação.
- O catálogo de tópicos fica no contrato; o consumidor seleciona apenas os campos de saída previstos. Reflexão e check-in saem apenas como ocorrência. Não existe exportação individual do Tutor.
- O fato da entrega é único por empresa, evento e destino. A fila de domínio existente recebe uma mensagem discriminada por entrega, só com os IDs; o consumidor lê o fato pelo contexto da empresa e fecha a tentativa. A notificação da fila pertence ao passo pós-commit. Retransmissões mantêm o ID do evento para idempotência no recebedor. Uma falha em destino não bloqueia outro.
- A máquina XState decide as transições persistidas da entrega; Effect executa as transações e o transporte com prazo. Uma tentativa anterior sem resultado ao iniciar nova tentativa é registrada como `sem_confirmacao`; uma resposta tardia atualiza o registro daquela tentativa. Sucesso tardio marca a entrega como entregue, inclusive depois de falha, cancelamento ou esgotamento. O histórico consulta a entrega e suas tentativas no mesmo instantâneo.
- Falhas de proteção, segredo, assinatura, transporte e prazo têm classificações distintas no histórico. A causa original é preservada no erro retornado ao consumidor; sua persistência segura permanece pendente.
- O transporte assina os bytes enviados com HMAC-SHA256; envia `X-Mind-Evento-Id` e `X-Mind-Assinatura: sha256=<hex>`. Não segue redirecionamentos nem envia cookies. A chave no destino contém 32 bytes aleatórios, informados em base64url sem padding pelo admin e compartilhados com o recebedor por canal próprio. Só o envelope AES-256-GCM (versão, nonce de 96 bits e cifra autenticada) é gravado; os dados autenticados atam empresa, destino e URL. Nenhuma rota devolve chave ou envelope.

## Composição e operação

- Em Alchemy, FilaEventos é a única fila ativa; seu consumidor lida com um item por invocação, com três reentregas nativas e uma única FilaEventosMorta compartilhada. Cada mensagem é confirmada ou devolvida às tentativas separadamente. Nenhuma implementação alternativa de DLQ.
- A composição deve ligar o consumidor da DLQ a `esgotarEntregaWebhook` e confirmar a mensagem após a transação. A operação fecha uma tentativa ainda aberta como `sem_confirmacao` e preserva entrega confirmada; sucesso tardio prevalece sobre esgotamento. A publicação da tarefa após o commit também depende de desfecho durável na composição (#89).
- `INTEGRACOES_CHAVE_PROTECAO` é um segredo de ambiente obrigatório com 32 bytes aleatórios em base64url sem padding, distinto de todas as chaves de destino. Ausência ou formato inválido não gera chave padrão e impede a operação protegida. Rotacionar a chave do destino afeta as próximas tentativas; não troque a chave de proteção sem procedimento explícito de migração dos envelopes.
- O mock valida a entrada de cadastro e rotação, mas não retém esse segredo e não simula assinatura ou emissão externa. A interface não deve manter o valor após o envio.
- Banco de desenvolvimento precisa ser recriado para a coluna de envelope obrigatória. A composição foi testada localmente, sem criar recursos Cloudflare nem chamar destinos reais.
- O catálogo ainda não traz duração assistida na conclusão de aula, nem projeção de temas agregados consentidos do Tutor; essas saídas não são simuladas.
