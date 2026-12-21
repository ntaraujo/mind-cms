## Problema

Na caixa do aluno, clicar em **Marcar como lida**, confirmar presença enquanto a primeira resposta está em trânsito e receber depois a resposta de leitura faz a ação **Confirmar presença** reaparecer. O servidor já confirmou a presença; a resposta antiga substitui o item inteiro na UI.

## Reprodução

Chromium Tear com a rota React real e respostas controladas na fronteira do contrato: `ler` → `confirmar` → `entregar-leitura`. Falha `presenca-confirmada-continua-sem-acao`, replay `tpbt1_VFBCVAEBqgarYNsGQZEDAAACAAAAAAAAAgAAAAAAAAEAAAAAbsItLw`, repetido com `--twice`.

## Escopo

Preservar os campos atuais da notificação ao aplicar o resultado da leitura individual. O PR #111 altera reconexão e mesclagem de marcar todas; não altera `marcarLida` nem `trocar`.

Referências: `docs/modulos/notificacoes.md`, `docs/estado-final.md`, `docs/arquitetura.md`, `docs/design.md` e `docs/decisoes.md`. QA integral pelo fluxo real fica para o fechamento.
