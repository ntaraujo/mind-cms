# Bem-estar (#23)

Questionário é dado no Postgres por empresa. A mesma definição demonstrativa do mock está disponível para a composição do seed #26 (quinze perguntas em escala). A composição do seed #26 deve chamar `gravarQuestionarioBemEstarDemonstracao(transacao, empresaId)` sob a transação de cada empresa e ativar explicitamente `bemEstarLigado` pela porta canônica `configuracao.gravarSobrescrita`. Este módulo não executa carga automática nem mantém um script paralelo. O servidor não cria questionário ao ler. Levantamento inicial e final guardam o ID do consentimento vigente conferido por Privacidade e não expõem as respostas brutas a administradores.

Rotas por oRPC: `questionarioAtivo`, `responderCheckin`, `minhaEvolucao` e `agregados`. A ativação usa a capacidade canônica de Configuração sem elevar o papel do aluno. Resposta e projeção por pilar, além da saída `checkin.respondido`, são gravadas na mesma transação. O evento não inclui as respostas nem as pontuações. A projeção administrativa conta uma vez cada pessoa (a observação mais recente no recorte) e não retorna pulso de grupo menor que cinco. Múltiplos check-ins não substituem pessoas distintas.

`trilha.concluida` habilita o check-in final somente se já havia um inicial até o instante do evento. A primeira conclusão elegível vincula a jornada ao final. O consumidor usa o recibo integrado do Worker. `usuario.removido` apaga os check-ins/observações do titular e a pendência final na empresa do evento. É o fato de remoção confirmada de Identidade que aciona a cascata. `privacidade.exclusao_solicitada` é um fato próprio de Privacidade, não um segundo gatilho para apagar os mesmos registros.

## Limites do rascunho

- A integração depende do contrato do #34: Progresso publica jornada e tema fechado somente sob consentimento vigente `bem-estar.reflexoes-temas`. Sem consentimento ou classificação envia tema nulo. Bem-estar não lê texto e só publica leitura agregada com cinco respondentes distintos por tema.
- A composição de `sinal.recebido` é compartilhada com Recomendação/Integrações. Um limiar de classificação e seus usos precisam ser explícitos antes de emitir indicador derivado.
- O contrato exige o `momento` da oferta que a pessoa respondeu, inicial ou final. Resposta de momento divergente é recusada antes da escrita. Repetições concorrentes também não duplicam a linha ou o evento. A UI deve usar o momento do formulário mostrado, sem promovê-lo a uma etapa nova em releitura.
