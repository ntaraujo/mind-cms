Módulo documentado em [docs/modulos/conteudo.md](../../../../docs/modulos/conteudo.md).

## Fronteiras de publicação e verificação local

- Publicar curso instala, na mesma transação do evento, a topologia de
  módulos e a ordem/participação das aulas do rascunho. Os IDs não mudam.
  Até republicar o curso, renomear, mover ou excluir um módulo ou uma aula
  no editor não altera o catálogo nem anterior/próxima. Publicar o texto
  de uma aula que já consta na topologia atual troca sua versão, sem
  trocar sua posição. Uma aula nova entra na topologia ao publicar o
  curso; continua invisível enquanto não tiver versão publicada.
- Catálogo, jornada e curso entregam o conteúdo publicado filtrado pelo
  pacote. O campo `encontro` permanece no contrato e sai `null` nas leituras
  de Conteúdo. A UI lê a Agenda e compõe o encontro na tela.
- O roteiro de QA oRPC verifica uma jornada inexistente, curso vazio,
  curso publicado, duas versões de ordem/título e exclusão de rascunho.
  Confere também anterior/próxima e acesso a versões específicas. A validação usa PG17
  limpo, RLS FORCE e papel da aplicação. No mock, a mesma sequência é
  percorrida pelo cliente usado pelo navegador. Não é QA de UI renderizada.
- Para indexar, a composição monta o cliente das rotas públicas
  `conteudoVersoes.aulaAtual` e `conteudoVersoes.documentoAtual` com o fato
  de publicação da tarefa no contexto oRPC. Esse contexto só autoriza a
  fonte do fato; a entrada HTTP não concede essa autorização. Cada rota lê
  o ponteiro vigente e o material publicado na mesma consulta. O Tutor chama
  a rota após obter exclusão mútua por fonte. A busca do aluno usa
  `fontesAutorizadas`, com o pacote vigente da empresa.
- A gravação publicada automaticamente continua dependente da fonte
  verificada de Mídia e da decisão de produto sobre como ligar a
  gravação à aula ao vivo. Não são inferidos arquivos ou duração.
