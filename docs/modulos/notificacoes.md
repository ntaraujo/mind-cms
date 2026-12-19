# Notificações

## Responsabilidade
Avisar o aluno no momento certo: push no celular (PWA), notificações dentro do app e lembretes.

## Não faz
Não decide prioridade (Recomendação) nem agenda evento (Eventos ao vivo).

## Dados que é dono
Inscrições de push por aparelho, preferências de notificação, notificações enviadas.

## Publica / consome
Publica `notificacao.enviada`. Consome `prioridade.definida`, `evento.agendado`, `inscricao.confirmada`, `aula.concluida` (lembrete de reflexão).

## Contrato
Registrar aparelho, ler e marcar notificações, ajustar preferências, ação rápida (confirmar presença).

## Telas
Sino no app; preferências na Privacidade.

## Detalhes e decisões
- PWA instalável com Web Push, inclusive iPhone com o app na tela inicial.
- Notificação com ação: "confirmar presença" sem abrir o app.
- Lembrete de reflexão: depois de concluir uma aula com bloco "aplique isso", pergunta se conseguiu aplicar.
- Notificação em tempo real no painel via Durable Object da empresa (WebSocket), sem polling.
- Respeita meta e preferências: nunca pressiona com sequência perdida.
- Aula baixada para ver offline faz parte do PWA (service worker), não deste módulo.
