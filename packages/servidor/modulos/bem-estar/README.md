# Bem-estar (#23)

Questionário é dado no Postgres por empresa. O seed usa a mesma definição demonstrativa oferecida pelo mock, com quinze perguntas em escala. O servidor não cria questionário ao ler. Levantamento inicial e final guardam o ID do consentimento vigente conferido por Privacidade e não expõem as respostas brutas a administradores.

Rotas por oRPC: `questionarioAtivo`, `responderCheckin`, `minhaEvolucao` e `agregados`. A ativação usa a capacidade canônica de Configuração sem elevar o papel do aluno. Resposta e projeção por pilar, além da saída `checkin.respondido`, são gravadas na mesma transação. O evento não inclui as respostas nem as pontuações. A projeção administrativa conta uma vez cada pessoa (a observação mais recente no recorte) e não retorna pulso de grupo menor que cinco. Múltiplos check-ins não substituem pessoas distintas.

`trilha.concluida` habilita o check-in final somente se já havia um inicial até o instante do evento. A primeira conclusão elegível vincula a jornada ao final. O consumidor usa o recibo integrado do Worker. `usuario.removido` apaga os check-ins/observações do titular e a pendência final na empresa do evento.

## Limites do rascunho

- A integração depende do contrato do #34: Progresso classifica em tema fechado somente com consentimento vigente de finalidade `bem-estar.reflexoes-temas` e publica jornada e tema (ou nulo), nunca texto. Bem-estar não lê a reflexão.
- A composição de `sinal.recebido` é compartilhada com Recomendação/Integrações. Um limiar de classificação e seus usos precisam ser explícitos antes de emitir indicador derivado.
- O contrato vigente infere o momento pelo check-in pendente. A chave única evita gravação simultânea duplicada da mesma etapa, mas um pedido antigo não carrega momento para que o servidor o distinga de um final futuro com o mesmo questionário. O fluxo da tela relê o estado; não se deve alegar replay tardio inequívoco até ligar a entrada ao momento.
