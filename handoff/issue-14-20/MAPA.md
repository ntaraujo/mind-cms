# Arquivo de trabalho #14 e #20

Branch de preservação incompleta, baseada em `1fce4ed4ad8610e5c2838499bbb37a8fff6b95c7` (`main` local na criação). Os arquivos `.patch` são deltas textuais, sem aplicação ao produto nesta branch. Não constituem entrega integrada, aprovação ou evidência de comportamento.

## Recortes coordenados

| Arquivo                     | Base do delta                              | Árvore de destino                          | Escopo                                                                                                                                                                                         |
| --------------------------- | ------------------------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-paridade-0c5944d.patch` | `190b7534893459eeb523c677359984713318e6e8` | `0c5944d5940c3ecf92db117869f9d38447eaff8e` | Reentrada e paridade da indexação de Tutor real e mock: `packages/mock/src/indice-tutor.ts`, `packages/servidor/modulos/tutor/indexador.ts`, `packages/servidor/modulos/tutor/repositorio.ts`. |
| `02-medicao-c27c2dd.patch`  | `190b7534893459eeb523c677359984713318e6e8` | `c27c2dd7c1b48f01181ae157dbc5a6707f6004ce` | Mensagem de uso, servidor, mock, avaliador e medidor da UI; cinco arquivos.                                                                                                                    |

As árvores são composições dependentes e não fazem parte da main desta branch. Os patches usam contexto zero; para reproduzir, disponibilize a árvore base exata identificada e confira cada patch com `git apply --unidiff-zero --check` antes de aplicar com `--unidiff-zero`; reconcilie os dois deltas e suas dependências em uma composição isolada. Uma aplicação sobre a main atual exige revisão de contexto. Os patches não incluem a correção separada do Worker que permitiu verificar a composição conjunta `ca2c88ac1496a505c09996a2da3fa1e0a9593d36`.

Na composição `c27c2dd`, `bun check --no-script -b` falhou com dois diagnósticos TS2554 repetidos em `packages/servidor/src/worker.ts:389`. Com o patch separado do Worker, o check integral da composição `ca2c88ac` relatou zero erros em 1.020 arquivos e sete projetos. Esses resultados são históricos de composições anteriores, não uma verificação do estado atual desta branch.

## Diferenças da composição real e mock

Os arquivos `03-integracao-NN.patch` são diffs por caminho de `649071a87b31457acba91996cebd093e0e60e743` (`origin/issue-14-reescrita-terra`, já publicado) para `d2776704ef2b00b90af95168729f105c644699e9`. Correspondem, na ordem, a:

1. `packages/contrato/src/tutor.ts`
2. `packages/mock/src/indice-tutor.ts`
3. `packages/mock/src/tutor.ts`
4. `packages/servidor/modulos/tutor/armazenamento.ts`
5. `packages/servidor/modulos/tutor/busca-cursos.ts`
6. `packages/servidor/modulos/tutor/carga-inicial.ts`
7. `packages/servidor/modulos/tutor/fluxo.ts`
8. `packages/servidor/modulos/tutor/indexador.ts`
9. `packages/servidor/modulos/tutor/mascara-fontes.ts`
10. `packages/servidor/modulos/tutor/portas.ts`
11. `packages/servidor/modulos/tutor/repositorio.ts`
12. `packages/servidor/modulos/tutor/rotas.ts`
13. `packages/servidor/modulos/tutor/schema.ts`
14. `packages/servidor/src/rotas/tutor-limite.ts`

Esses patches são incrementos dependentes, sujeitos a revisão da composição e das fronteiras reais. Os recortes `01` e `02` se sobrepõem a alguns caminhos de `03` e têm bases diferentes: não aplicar cegamente em sequência. As demais dependências da árvore integrada pertencem a seus responsáveis. O branch publicado #20 usado para comparação é `74b3b9d5f6429fb91faf633631141af3cafb6d7e` (`origin/issue-20-avaliacao-tutor`).

## Exclusões deliberadas

- `avaliacao/casos/**` e `avaliacao/relatorios/**`: casos e resultados, inclusive possíveis dados individuais.
- `avaliacao/avaliar-tutor.ts` como delta integral de `d2776704`: excluído após triagem de conteúdo sensível; o pequeno delta de consumo de `uso` está em `02`.
- `avaliacao/casos.ts`, `avaliacao/juiz.ts`, `avaliacao/sessoes.ts`, `avaliacao/README.md`: não incluídos na composição integral; podem envolver dados, configuração de sessão ou prompts e exigem revisão própria.
- `packages/servidor/modulos/tutor/modelos.ts` e `packages/servidor/modulos/tutor/embeddings-carga.ts`: preservados nos branches já publicados quando existentes; contexto de prompts e credenciais não é copiado neste arquivo.
- `packages/**/auth.ts`, `packages/**/contas.ts` e arquivos de identidade/contas: excluídos.
- Arquivos de mídia, seed, documentos autorais, lockfile, migrations e alterações de outros módulos: fora deste recorte; sem cópia de payloads individuais.

Triagem automatizada por termos de credencial e prompt foi aplicada aos deltas incluídos. Ela não substitui revisão independente de privacidade e conteúdo antes de qualquer aplicação ou divulgação adicional. As referências históricas são objetos Git locais; dependências e blobs precisam estar disponíveis ao destinatário.
