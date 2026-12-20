Módulo documentado em [docs/modulos/recomendacao.md](../../../../docs/modulos/recomendacao.md).

### Fronteiras da #22

As tabelas de Recomendação isolam por empresa sinais recebidos, regras, perfil inicial e decisão calculada. A leitura escopa também pelo aluno. A resposta aberta do perfil não é persistida. O adaptador de modelo classifica exclusivamente em lista fechada e redige uma frase depois da decisão por regra.

Recomendação consome configuracao.minhaConfiguracao({}) pelo contrato do aluno autenticado. Só recebe atribuições efetivas e não recria camadas, validade, resolução nem expõe a origem de gestão: a apresentação usa apenas o rótulo Configuração e o texto explicitamente visível. A visão administrativa do mock usa a leitura de gestão já autorizada, sem trocar a sessão; ambas compartilham a projeção. No Worker ainda faltam ligar as fontes reais de Catálogo (#33), Progresso (#34), agenda e IA, além da composição da leitura de Configuração com a mesma sessão.

O consumidor do Worker usa o recibo comum e grava o sinal com o mesmo identificador do evento. O sinal neutro checkin-concluido registra somente o fato e o recibo: não classifica, invalida ou altera a prioridade. Eventos atrasados não substituem projeção mais recente. Um evento global de Configuração não assume uma empresa; a camada global atual é resolvida na próxima leitura. Leituras não persistem nem publicam prioridades, inclusive “ver como aluno”. A atualização de perfil grava sua decisão e saída na mesma transação e publica depois do commit, sem enviar indicador individual ou identificador de chave a Notificações. Os demais consumidores registram entradas e invalidação; o recálculo persistente ao consumir esses eventos depende da composição autorizada do Worker.

### Roteiro manual

1. Em banco local exclusivo, aplicar as migrações do zero e cadastrar regras de demonstração. Usar os perfis fictícios aluno/admin de uma empresa.
2. Pelo Início, conferir a regra disponível sem sinais. Publicar pelo módulo de origem um sinal de estresse alto de curta validade. Conferir Flow primeiro e consultar a origem visível.
3. Após a validade, abrir novamente o Início. Conferir que o sinal não aparece, sem limpeza periódica, e que a ordenação volta à regra interna. Reentregar o mesmo ID e confirmar que não se duplica o fato.
4. Em Configuração, atribuir curso com prazo, consultar o Início e confirmar a precedência nas visões do aluno e do admin. Remover a atribuição e conferir a próxima leitura.
5. Ao responder ao perfil inicial, consultar o outbox por uma conexão independente após a publicação. Confirmar a mesma empresa e ausência de indicação individual. Abrir novamente a ordenação e a visão administrativa, verificar que leituras não publicam negócio e repetir a mesma decisão para confirmar deduplicação.
6. Responder ao perfil inicial em uma sessão de aluno, usando texto fictício com dado a ser mascarado. Confirmar que a resposta persistida contém apenas tema e campos do perfil. Uma resposta inválida do provedor deve retornar erro tipado e não modificar o perfil existente.

O ambiente local pode usar fonte e provedor fictícios para validar as fronteiras; isso não prova o deploy, uma chamada real ao Workers AI ou os produtores externos.

### Catálogo publicado para o recálculo de serviço

A [análise §1 da #22](https://github.com/ntaraujo/mind-cms/issues/22#issuecomment-7886831337)
define as fontes do recálculo. A composição interna
`comporCatalogoElegivelDaRecomendacao` une os donos reais de pacote e catálogo:
Empresas exige uma capacidade de vínculo ativo de Identidade para o mesmo
aluno e empresa, e consulta apenas o pacote vigente; Conteúdo reutiliza a
consulta de publicação e a RLS do catálogo do aluno. As transações de leitura
não assumem sessão do aluno nem acesso de Plataforma. A saída contém apenas
as chaves e o pilar usados nas decisões, sem agenda, rascunho ou detalhe de aula.

Não grava decisões nem publica eventos. Uma nova leitura aplica o vínculo,
o pacote e a publicação vigentes. Vínculo ausente ou divergente encerra a
operação; empresa ausente ou indisponibilidade da fonte não viram catálogo vazio.
O contrato HTTP existente não mudou. A composição não foi ligada ao Worker
ou à fila e ainda precisa do leitor real de vínculo ativo de Identidade.
Não usa `empresas.configuracao` porque essa rota exige sessão real.

A composição de recálculo do Worker emite a identidade de serviço tipada de
Recomendação e a passa às capacidades de vínculo, enumeração e progresso.
Configuração, Empresas, Conteúdo e Recomendação usam o identificador do
serviço no contexto transacional da empresa alvo. A composição ainda não é
instalada no consumidor da fila.
