# Handoff WIP — seed e mídia #26

Esta branch registra patches históricos para integração e revisão. O código da branch permanece na main pública; os patches dependem de bases de composição e não foram aplicados à main.

## Mapa

| Patch | Base | Destino | Estado e uso |
| --- | --- | --- | --- |
| `01-porta-e-projecao.patch` | árvore `d2776704ef2b00b90af95168729f105c644699e9` | árvore `3243a2973577a6544792777c00f8af63a88f37b0` | Porta local de Mídia e projeção pública. WIP de composição; a #89 também integra esse contexto. |
| `02-falhar2.patch` | árvore `3243a2973577a6544792777c00f8af63a88f37b0` | árvore `c2c73258a6ecd3c5a3ccd322c89e33142439da6f` | Classificação e proteção de falhas de Mídia. WIP dependente da etapa anterior. |
| `03-host-parcial.patch` | árvore `d2776704ef2b00b90af95168729f105c644699e9` | árvore parcial `7b2fdd1c0a14763ee7a1b65569bd3cc7d4ee4545` | Variante de host de demonstração derivada da árvore histórica `7ef8b92f`; nove caminhos, com um caminho deliberadamente excluído. Patch de contexto zero, aplicar com `git apply --unidiff-zero`. |

Os hashes de árvore identificam conteúdo, sem representar commits nem garantir disponibilidade dos objetos em outro clone. O integrador precisa obter as bases de composição de fonte autorizada e conferir sua identidade antes de aplicar os patches. Todos os patches usam contexto zero e requerem `git apply --unidiff-zero`. As etapas 01 e 02 são sequenciais; a 03 é uma variante independente sobre a base indicada e requer integração explícita com as demais.

## Exclusões

- O caminho de eventos do mock da variante de host permanece local: seu diff contém identificadores de demonstração. Por isso o patch 03 é parcial e não restaura integralmente `7ef8b92f`.
- Contas, dados individuais, valores de ambiente, credenciais, mídia, arquivos gerados e conteúdo de origem não estabelecida permanecem locais.
- Variações antigas e worktrees compartilhadas cuja autoria ou procedência integral não foi estabelecida permanecem locais. Branches já publicadas da #26 continuam nas respectivas referências remotas.
- As árvores de composição completas e commits sintéticos não são incluídos.

## Verificações

Os patches 01 e 02 representam estágios previamente verificados por `bun check --no-script -b` em suas composições locais; isso não verifica a variante parcial nem a integração futura. Nesta branch, `bun check --no-script -b` passou em 413 arquivos e cinco projetos. Nenhum fluxo de produto, mídia ou serviço foi executado para este handoff.
