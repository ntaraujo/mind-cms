# Notificações

Responsabilidade e limites: [docs/modulos/notificacoes.md](../../../../docs/modulos/notificacoes.md).

## Caixa, cursor e saída

A caixa, preferências e aparelhos são restritos à empresa e ao titular por RLS forçada.
A inscrição confirmada que antecede o agendamento é preservada como projeção do
evento de Eventos ao vivo, não como outra fonte de inscrições. A ação rápida chama
a rota pública de Eventos ao vivo e só altera a própria caixa após a resposta.

O processador usa o recibo compartilhado do evento e grava item de caixa e
`notificacao.enviada` na mesma transação. O cursor crescente é alocado na linha
da preferência do titular, sob o mesmo lock da transação. Assim, uma gravação
mais lenta do mesmo titular não pode sair atrás do cursor de outra mais nova.
O cliente usa o ID opaco via metadado oRPC (não recebe a sequência interna).
Na reconexão o cursor e a leitura de itens ficam limitados à empresa e ao titular.

O Durable Object por empresa usa a API de WebSockets hibernáveis; cada conexão
fica etiquetada com seu usuário. Guarda apenas a indicação do último cursor
entregue e emite sinal de mudança, nunca uma cópia durável da caixa. A API lê
o banco só na abertura ou ao receber sinal de mudança pós-commit, sem polling.
O limite de duração da conexão limita a espera; permite reconectar com o cursor
já entregue. Uma conexão com erro não impede o despertar das outras.

## Limites do candidato

O Worker entrega `inscricao.confirmada` à caixa na mesma transação do
recibo da fila compartilhada, sem portas de Identidade/Conteúdo nesse caminho.
A fila e DLQ continuam compartilhadas com Integrações. O aviso do Durable
Object é pós-commit em `notificacao.enviada`. A prova local usa o consumidor
real da fila com transporte simulado, não uma aplicação publicada.

O cadastro de um aparelho armazena a inscrição de Push, não comprova um envio
externo. O plano interno usa uma mensagem tipada por aparelho na fila existente,
sem URL, chaves ou texto na mensagem. Preferências e expiração são relidas
antes da preparação de cada tentativa. O despacho e o transporte efetivo
continuam dependentes de configuração VAPID e biblioteca aprovadas, e o Service Worker permanece na frente de interface. A entrega
integrada de agenda e reflexão depende das rotas públicas dos donos do
público elegível (Identidade/Empresas) e do bloco "aplique isso" publicado
(Conteúdo); o consumidor tem portas tipadas, sem buscar tabelas de outros
módulos nem substituir esses dados por valores inventados. A notificação de
prioridade aguarda a decisão sobre sua preferência no contrato compartilhado.
