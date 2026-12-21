# Handoff WIP — Notificações #24

Este diretório preserva recortes locais de interface em patches textuais. A
branch é um arquivo de transferência; os patches não estão aplicados ao
produto desta branch. O trabalho depende de composição ainda não publicada e
de revisão independente e QA. Não representa entrega concluída.

Os arquivos de patch preservam linhas de contexto vazias do formato unified
diff. A checagem de whitespace da própria branch aponta esses espaços como
trailing whitespace; eles fazem parte dos patches originais.

## Sequência conciliada com Tear

| Patch                         | Árvore de entrada                          | Árvore de saída                            | Recorte                                           |
| ----------------------------- | ------------------------------------------ | ------------------------------------------ | ------------------------------------------------- |
| `03-integracao-d277.patch`    | `d2776704ef2b00b90af95168729f105c644699e9` | `705afcec0a6ad5bf18ac0fdc13d52e20affffaa0` | Projeção compartilhada, painel e sinos            |
| `04-falhas-705.patch`         | `705afcec0a6ad5bf18ac0fdc13d52e20affffaa0` | `dd743afde4feae58668e5b8fef28b08e034609b4` | Falhas persistentes das ações                     |
| `05-concorrencia-dd743.patch` | `dd743afde4feae58668e5b8fef28b08e034609b4` | `9fe7e3b3b1e4a0d94e3db4c84918e61cf4d1f7c4` | Pendências concorrentes por identidade e operação |

`d2776704…` é uma árvore de composição local, não um commit publicado.
Inclui trabalho de outras frentes, inclusive a apresentação de Tear dos PRs
#166, #169 e #172. Os três patches acima contêm apenas o delta desta frente
sobre essa árvore; sua aplicação exige obter a composição exata com a
coordenação. O commit sintético local `b30aede5962d8dd051b3a33e19ccf7cda6c83a26`
apontava para essa árvore e não foi publicado.

Com a árvore exata disponível em uma worktree limpa e isolada, aplique em
ordem `03`, `04` e `05` usando `git apply --check` e depois `git apply` para
cada arquivo. Confira o diff e preserve a chave de `EstruturaAluno`, o painel,
o layout e as alterações posteriores dos respectivos donos. Numa composição
móvel, os patches são referências para conciliação; a aplicação direta pode
falhar ou substituir mudanças de terceiros.

## Histórico alternativo anterior

`01-projecao-aa7.patch` parte da árvore `aa7f3bf91260bb138b819058ad83dbedbf9bf131`
após a aplicação do patch da chave de identidade pertencente a outra frente,
resultando na base `62039e3073fe308aaa8099f1d5526e0367fadb42` e destino
`7146fa34180fbc7a88d446084d74da80b50ec547`. `02-revisao-714.patch` parte dessa
última árvore e resulta em `3c1fad5b36fbff7141a9dea9bf785014d3ba2ee5`.
Esses dois arquivos documentam a implementação anterior ao encaixe de Tear;
são uma alternativa histórica, não devem ser aplicados junto de `03`.

## Limites e verificação registrada

A integração até `9fe7e3b3…` passou por `bun check --no-script -b` integral
na worktree de composição, em 1.012 arquivos e 7 projetos; a aplicação dos
patches e `git diff --check` foram verificados em índices locais isolados.
Essas verificações referem-se à composição local, não ao produto desta branch.
O fluxo funcional, ordens concorrentes, painel e integração na base atual
aguardam validação. Os detalhes estão na issue #24, comentários
`7919759464`, `7920046636` e `7920241896`.
