Módulo documentado em [docs/modulos/configuracao.md](../../../../docs/modulos/configuracao.md).

## Contrato e integração

- `configuracao.cadeia` resolve em ordem padrão, global, empresa, turma ou trilha e aluno. As atribuições têm uma cadeia independente por objeto; escalar mantém a cadeia única, com padrão definido no contrato.
- `configuracao.sobrescritas`, `gravarSobrescrita` e `removerSobrescrita` administram o mesmo registro que a resolução lê. A identidade de uma atribuição é chave, camada, alvo e objeto; gravar o mesmo objeto no mesmo alvo preserva o identificador. Ausência de remoção ou gravação idêntica não publica.
- Administração atua na própria empresa; plataforma pode selecionar outra empresa e é a única que altera a camada global. Uma chave de API pertence à sua empresa e exige `configuracao:ler` ou `configuracao:alterar`, conforme a operação.
- A composição de Identidade (#6) fornece a sessão ou o `ContextoChaveApi` já verificado. A chave informa um identificador público persistente; não propague a credencial ou seu hash. O Worker isolado da #4 ainda não resolve essas credenciais.
- A mutação grava o fato e `configuracao.alterada` na mesma transação. O evento identifica o registro, sem copiar a sobrescrita. A publicação ocorre pós-commit. No alvo global, o envelope usa `empresa: null` e o outbox e os recibos preservam suas políticas de RLS próprias. Os demais eventos usam o escopo da empresa.
- `configuracao.minhaConfiguracao({})` resolve somente para o aluno autenticado, na sua empresa e sem recorte indicado pelo chamador. Progresso e Recomendação recebem os dois escalares e as atribuições efetivas com seu texto visível, sem cadeia, origem ou identificadores de gestão. A consulta não altera estado nem publica evento de negócio.
- A composição fornece as portas tipadas aos consumidores sem que outro módulo leia esta tabela. Progresso decide como usar os padrões de limite de vídeo de 0,8 e duas aulas semanais definidos em `@mind/contrato`.
- A migração gerada é para um banco de desenvolvimento recriado, como exige o projeto. Não há backfill de registros do modelo anterior: ele não identificava o objeto nas chaves de atribuição.

## Leitura interna para o recálculo de Recomendação (#22)

[Análise §1 na issue #22](https://github.com/ntaraujo/mind-cms/issues/22#issuecomment-7886831337).
A composição interna fornece a porta de Identidade que devolve o vínculo ativo
do aluno na empresa e a turma, quando houver. Entrada: empresa e aluno opacos;
vínculo ausente ou divergente é erro explícito. Configuração consulta somente
suas sobrescritas globais e os alvos efetivos da empresa, turma e aluno com o
mesmo resolvedor de `minhaConfiguracao`. A saída para Recomendação são apenas
as atribuições vigentes (obrigatórios e prioridades), sem cadeia ou histórico.
A consulta não publica evento, não escreve e não depende da ordem de chegada
de fatos: repetição, atraso e expiração são resolvidos lendo o estado vigente.
A porta não é uma rota HTTP e não cria sessão de aluno. A composição no Worker
ainda depende do produtor real de vínculo ativo de Identidade.
