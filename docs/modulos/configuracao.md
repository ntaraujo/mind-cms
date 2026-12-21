# Configuração

## Responsabilidade
Resolver qualquer valor ajustável pelas camadas padrão, global, empresa, turma ou trilha, e aluno, com origem, validade e texto visível.

## Não faz
Não interpreta o significado dos valores. Recomendação, Notificações e Bem-estar decidem o que fazer com eles.

## Dados que é dono
Sobrescritas: chave, camada, alvo, valor tipado, origem, validade, texto visível.

## Publica / consome
Publica `configuracao.alterada`. Não consome.

## Contrato
Ler valor resolvido (com a cadeia que levou a ele), gravar sobrescrita, remover sobrescrita. Disponível para admin, plataforma e chaves de API com escopo.

## Telas
"Ver como aluno" (mostra a cadeia); "Por que estou vendo isso?" na Privacidade.

## Detalhes e decisões
- Cada chave de configuração tem tipo definido no contrato; valor fora do tipo não compila.
- Sobrescrita vencida deixa de valer sozinha na leitura; nenhum processo limpa periodicamente.
- Exemplos de chaves: prioridade de trilha, trilha obrigatória com prazo, questionário do perfil inicial, regra de recomendação, módulo de bem-estar ligado, meta semanal padrão.

## Atribuições no contrato único

- Cada sobrescrita tem identificador estável. No mesmo alvo/camada, uma chave de atribuição pode ter várias sobrescritas, uma por objeto. A prioridade identifica curso ou jornada; a obrigação identifica curso e guarda o prazo. Chaves escalares continuam com uma sobrescrita por chave/alvo.
- `configuracao.cadeia` devolve uma cadeia vigente por objeto. A mesma rota recebe o aluno da empresa da credencial por `usuarioId` ou o contexto explícito (empresa, recorte turma/trilha e aluno). Uma chave escalar sem sobrescrita tem a cadeia do padrão. Uma chave de atribuição sem vigentes não tem objeto nem cadeia.
- `configuracao.sobrescritas` lista registros em gestão, inclusive vencidos. Filtros nulos significam toda a empresa da credencial; o alvo global é explícito e exige plataforma na gestão. `gravarSobrescrita` preserva o identificador da mesma chave/alvo/objeto e `removerSobrescrita` remove pelo identificador no escopo autorizado.
- Repetir uma gravação idêntica ou uma remoção já realizada não publica alteração. O evento único `configuracao.alterada` identifica sobrescrita, chave, alvo e ação sem publicar valor, texto ou origem.
