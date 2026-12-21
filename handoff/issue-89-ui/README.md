# Arquivo cumulativo de UI — issue 89

Este arquivo preserva trabalho incompleto para análise posterior. Ele é cumulativo e não substitui os patches incrementais das demais branches.

- Base original do delta: commit `c367d970f8346dc5f1054acc8ef7403be7643119`, árvore `4a2b3c6d5001adc434bd19280441fd67882e7aa7`.
- Destino original: árvore `5c0167c3bf3898619abe5c964a2f6a9c28e565a6`.
- Base pública da branch de arquivo: `1fce4ed4ad8610e5c2838499bbb37a8fff6b95c7`.
- Patch: `ui-c367-5c0167.patch`, contendo alterações selecionadas de `packages/ui/src/`, `packages/ui/package.json` e `packages/ui/tsconfig.json`.

## Aplicação

O patch foi extraído em relação à base original, não à base pública da branch de arquivo. Para inspecionar a aplicabilidade, use `git apply --check handoff/issue-89-ui/ui-c367-5c0167.patch` em uma cópia limpa da base original com o patch disponível. A integração na base pública exige revisão e resolução de conflitos, preservando o trabalho já publicado, inclusive o de Tear. O patch contém referências a contratos e composição externos ao seu escopo; sua presença aqui não garante compilação nem comportamento.

O manifesto de dependências registra as entradas TipTap da candidata. O tsconfig registra referências a arquivos do seed da candidata. Ambos são evidência de composição e requerem avaliação junto às dependências correspondentes, que não estão incluídas neste arquivo.

## Exclusões

- `packages/ui/src/routes/entrar.tsx`: fluxo de autenticação e redefinição de senha, excluído por cautela.
- `packages/ui/src/routeTree.gen.ts`: artefato gerado; deve ser regenerado pelo fluxo apropriado após integração.
- Alterações fora dos caminhos selecionados, incluindo lockfile, contratos, servidor, mock, seed, configuração da raiz e artefatos: fora do escopo deste arquivo.
- Nenhum runtime ou dependência foi copiado para esta branch.
