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
