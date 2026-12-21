# Backup parcial de integração móvel e perfil

Este diretório preserva patches para revisão e integração posterior. A branch é
baseada na main pública `1fce4ed4ad8610e5c2838499bbb37a8fff6b95c7`; os patches
não estão aplicados à aplicação dessa branch.

## Reconciliação móvel

`mobile-190b-5210.patch` registra o delta dos 12 caminhos de UI entre as árvores
locais `190b7534893459eeb523c677359984713318e6e8` e
`5210e705910bfae636f7c34c8ae50dae855426b9`. Os comportamentos móveis são
originários dos PRs #190–#195; a coordenação preparou sua reconciliação, sem
reivindicar autoria das frentes de Tear. O patch contém somente o delta entre
essas árvores; alterações anteriores de player e projeção de avisos permanecem
nas frentes de seus responsáveis.

As árvores são objetos locais e podem não existir em outro clone. A aplicação
exige a candidata reconciliada correspondente à primeira árvore. O contexto do
patch usa zero linhas; em caso de divergência, reconciliar manualmente e revisar
as APIs e o escopo por identidade. A árvore `6544392f` tem alterações
sobrepostas nos avisos e requer reconciliação pelo integrador.

## Seleção de perfil #22

`perfil-22-d277.patch` é o ajuste isolado sobre a árvore local
`d2776704ef2b00b90af95168729f105c644699e9`: ordena cópia dos cursos por ID da
jornada, título e ID antes da seleção mock. A análise prévia está em
https://github.com/ntaraujo/mind-cms/issues/22#issuecomment-7920159718.
O patch depende da implementação presente nessa árvore e preserva a ordem dos
demais consumidores. A localização do motor e o critério editorial da faixa
padrão são decisões separadas.

## Limites

Os patches são trabalho parcial, sem aprovação de integração nem QA. O check
integral da composição móvel anterior falhou em `worker.ts` por argumento
ausente de `criarBancoWorker`; esse Worker ficou idêntico à base e sua correção
pertence ao integrador. A árvore `5210e705` teve instalação congelada padrão;
o Bun informou dois postinstalls bloqueados. Nenhum conteúdo de outra worktree
ou patch de player/avisos foi incluído como delta próprio.
