Módulo documentado em [docs/modulos/recomendacao.md](../../../../docs/modulos/recomendacao.md).

### Fronteiras da #22

As tabelas de Recomendação isolam por empresa sinais recebidos, regras, perfil inicial e decisão calculada. A leitura escopa também pelo aluno. A resposta aberta do perfil não é persistida. O adaptador de modelo classifica exclusivamente em lista fechada e redige uma frase depois da decisão por regra.

Recomendação usa as rotas/portas de Conteúdo, Progresso, Eventos e Configuração. A porta de atribuições recebe as decisões efetivas de Configuração, não cria outro modelo de sobrescritas. As rotas de servidor deste diretório são compostas quando estas fontes estiverem disponíveis no Worker. O mock já usa a Configuração canônica (#48) na projeção própria e na visão administrativa. No Worker resta ligar essa fonte por uma leitura autorizada de atribuições do aluno, além das rotas reais de Catálogo (#33) e Progresso (#34).

O consumidor do Worker usa o recibo comum e grava o sinal com o mesmo identificador do evento. Eventos atrasados não substituem projeção mais recente. Um evento global de Configuração não assume uma empresa; a camada global atual é resolvida na próxima leitura. Leituras não persistem nem publicam prioridades, inclusive “ver como aluno”. A atualização de perfil grava sua decisão e saída na mesma transação e publica depois do commit, sem enviar indicador individual ou identificador de chave a Notificações. Os demais consumidores registram entradas e invalidação; o recálculo persistente ao consumir esses eventos depende da composição autorizada do Worker.

### Roteiro manual

1. Em banco local exclusivo, aplicar as migrações do zero e cadastrar regras de demonstração. Usar os perfis fictícios aluno/admin de uma empresa.
2. Pelo Início, conferir a regra disponível sem sinais. Publicar pelo módulo de origem um sinal de estresse alto de curta validade. Conferir Flow primeiro e consultar a origem visível.
3. Após a validade, abrir novamente o Início. Conferir que o sinal não aparece, sem limpeza periódica, e que a ordenação volta à regra interna. Reentregar o mesmo ID e confirmar que não se duplica o fato.
4. Em Configuração, atribuir curso com prazo, consultar o Início e confirmar a precedência nas visões do aluno e do admin. Remover a atribuição e conferir a próxima leitura.
5. Ao responder ao perfil inicial, consultar o outbox por uma conexão independente após a publicação. Confirmar a mesma empresa e ausência de indicação individual. Abrir novamente a ordenação e a visão administrativa, verificar que leituras não publicam negócio e repetir a mesma decisão para confirmar deduplicação.
6. Responder ao perfil inicial em uma sessão de aluno, usando texto fictício com dado a ser mascarado. Confirmar que a resposta persistida contém apenas tema e campos do perfil. Uma resposta inválida do provedor deve retornar erro tipado e não modificar o perfil existente.

O ambiente local pode usar fonte e provedor fictícios para validar as fronteiras; isso não prova o deploy, uma chamada real ao Workers AI ou os produtores externos.
