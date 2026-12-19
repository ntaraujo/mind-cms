# Integrações

## Responsabilidade
Ligar a plataforma a sistemas externos, nos dois sentidos: webhooks de saída, API pública de consulta e administração, e sinais de entrada.

## Não faz
Não tem regra de negócio própria; traduz eventos para fora e sinais para dentro.

## Dados que é dono
Destinos de webhook por empresa (URL, eventos escolhidos, segredo de assinatura), entregas e tentativas, sinais recebidos (repassados à Recomendação).

## Publica / consome
Publica `sinal.recebido`. Consome todos os eventos que uma empresa pode assinar.

## Contrato
Cadastrar destino, escolher eventos, ver entregas, reenviar não; receber sinal (prioridade, atribuição com prazo, lembrete, contexto para o tutor, check-in a inserir na trilha).

## Telas
Chaves de API e webhooks (admin).

## O que sai
- Eventos de aprendizagem: matrícula, aula iniciada e concluída (com tempo assistido), trilha concluída, presença, check-in respondido.
- Reflexão: só que foi enviada, nunca o texto.
- Dúvidas do tutor: só temas agregados, com consentimento do aluno; nunca a pergunta, nem mascarada.

## O que entra
- Prioridade ("veja isto primeiro"), com validade e texto visível opcional.
- Atribuição obrigatória com prazo (ex.: trilha de riscos psicossociais até uma data).
- Lembrete na hora certa.
- Contexto resumido para o tutor (muda o foco dos exemplos, nunca a fonte).
- Check-in de bem-estar a inserir no fim de um módulo.

## Detalhes e decisões
- Cada envio é assinado (HMAC com o segredo do destino) e tem id de evento para idempotência.
- Cada entrega é uma mensagem própria na fila, com nova tentativa e fila de mensagens mortas; um destino lento não atrasa outro.
- Chaves de API com escopos por empresa; o painel admin usa a mesma API.
