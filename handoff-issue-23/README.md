# Backup WIP da issue 23

Este diretório preserva recortes de código para investigação posterior. São
patches históricos, não uma implementação integrada à main nem um conjunto
pronto para aplicação em sequência sobre ela.

A variante pública do [PR #54](https://github.com/ntaraujo/mind-cms/pull/54)
permanece na própria branch do PR. Os commits regravados com patches idênticos
das cadeias seguintes foram representados uma única vez.

## Cadeias preservadas

- `9f28623`, `795c648`, `203061e`: evolução, serviços e composição da
  worktree `issue-23-bem-estar-main`. O patch de `203061e` exclui os arquivos
  gerados da migration.
- `0ca7af4`, `44eb4dc`, `23be534`, `0472aaf`: reescrita até
  `issue-23-reescrita-terra`.
- `2f10ecb`, `bf04466`, `68ee6a1`, `cc07d74`: diferenças posteriores até
  `issue-23-erros-consentimento`.
- `8cc89c8`: diferença própria de `issue-23-ponte-publica`, após os commits
  equivalentes da cadeia anterior.
- `f794686`, `16f49d0`, `c4b69fe`: agregados até
  `issue-23-agregados-ponte`.
- `ponte-nao-rastreada.patch`: arquivo não rastreado da worktree
  `r5-bem-estar-ponte`.
- `mock-titular.patch`: alteração não commitada da worktree
  `issue-23-bem-estar-mock-titular`.

## Limites

As cadeias têm bases históricas e dependências diferentes. Os patches conservam
contexto para revisão, inclusive trechos de APIs anteriores. Há sobreposição
parcial entre as duas implementações; elas representam alternativas distintas.
A rota agregada e a ponte dependem de capacidades externas aos recortes.

Permanecem locais os arquivos gerados de migration de `203061e`, incluindo o
snapshot, os ancestrais de outras issues e as alterações próprias de
Privacidade da base `f9144ea`. Os originais e suas worktrees foram preservados.
Não foram incluídos dados de execução, respostas individuais ou credenciais.
