## O que mudou

A leitura individual atualiza somente `lidaEm` no item já exibido. Uma resposta anterior de leitura preserva a remoção da ação rápida após confirmação de presença. Closes #133.

## O que permanece igual

Contrato, backend, fluxo de ação rápida e alterações de reconexão e marcar todas do PR #111 permanecem fora deste recorte.

## Análise §1

Responsabilidade: aplicar leitura individual ao estado local da caixa. Entrada: interação do aluno e `Notificacao` retornada por `marcarLida`. Saída: `lidaEm` do item local, consumido pela lista, contagem e indicador de leitura. O clique dispara a requisição; a tela não publica evento de domínio. Em qualquer ordem entre leitura e ação rápida, a resposta de leitura preserva os demais campos atuais.

## Verificação

- `bun run typecheck` integral: 381 arquivos, cinco projetos, zero erros.
- `bun fmt --no-script packages/ui/src/routes/_aluno/notificacoes.tsx`: um arquivo inalterado.
- `git diff --check`: passou.
- Chromium Tear externo, componente React real, respostas controladas na fronteira do contrato: a sequência `ler → confirmar → entregar-leitura` falhou antes e passou depois, replay duas vezes idêntico. Token: `tpbt1_VFBCVAEBqgarYNsGQZEDAAACAAAAAAAAAgAAAAAAAAEAAAAAbsItLw`.
- Exploração após correção: 50 execuções, 96 passos, sem falhas.

## QA, prints e riscos

O modelo externo representa o atraso de entrega da resposta após o processamento da leitura. QA manual pelo fluxo real e capturas de tela pertencem à fase final e estão pendentes. A integração com #111 exige revisar o arquivo compartilhado; o diff desse PR não altera `marcarLida`. Solicito revisão independente pela coordenação. Sem merge.
