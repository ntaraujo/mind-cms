Módulo documentado em [docs/modulos/conteudo.md](../../../../docs/modulos/conteudo.md).

## Fronteiras de publicação e verificação local

- Publicar curso instala, na mesma transação do evento, a topologia de
  módulos e a ordem/participação das aulas do rascunho. Os IDs não mudam.
  Até republicar o curso, renomear, mover ou excluir um módulo ou uma aula
  no editor não altera o catálogo nem anterior/próxima. Publicar o texto
  de uma aula que já consta na topologia atual troca sua versão, sem
  trocar sua posição. Uma aula nova entra na topologia ao publicar o
  curso; continua invisível enquanto não tiver versão publicada.
- O encontro de um curso não é dado gravável. Catálogo, jornada e
  detalhe projetam o primeiro encontro ativo com sessão autorizada
  realmente ligada ao curso, a partir das rotas de agenda/detalhe de
  Eventos ao vivo. A agenda é lida uma vez por requisição, e o resultado
  não fica persistido no curso. Nenhum encontro de outra empresa é
  reaproveitado só porque ela tem acesso ao mesmo curso.
- O roteiro de QA oRPC verifica uma jornada inexistente, curso vazio,
  curso publicado, duas versões de ordem/título e exclusão de rascunho.
  Confere também anterior/próxima, acesso a versões específicas e
  troca de encontro sem publicar o curso de novo. A validação usa PG17
  limpo, RLS FORCE e papel da aplicação. No mock, a mesma sequência é
  percorrida pelo cliente usado pelo navegador. Não é QA de UI renderizada.
- A gravação publicada automaticamente continua dependente da fonte
  verificada de Mídia e da decisão de produto sobre como ligar a
  gravação à aula ao vivo. Não são inferidos arquivos ou duração.
