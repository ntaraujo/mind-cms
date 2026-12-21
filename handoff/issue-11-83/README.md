# Recortes WIP: vídeo e editor (#11/#83)

Estes arquivos são patches textuais de trabalho ainda dependentes de composição e revisão. A branch tem como base `origin/main` em `1fce4ed`; os patches não estão aplicados ao produto.

## Player, rota e fila

- `01-player-c367.patch`: player conciliado com a apresentação do #178, sobre `c367d97`; incorpora o recorte da árvore `74037602d00b6d4edef8b908766bad997f2d0e82`. A falha de apresentação é terminal e o erro visual não oferece reenvio do mesmo endereço.
- `02-rota-c367.patch`: interface da rota sobre `c367d97`, para o player e a fila de progresso. A interface móvel posterior pertence a outra composição; esse patch precisa ser conciliado com ela.
- `03-fila-c367.patch`: fila de progresso por empresa, usuário e aula, recortada entre `c367d97` e `5210e705`.
- `04-projecao-5210.patch`: projeção por origem e sequência e precedência de interação local, sobre a árvore de composição `5210e705`. A árvore produzida na aplicação isolada foi `d4f6278f19ca32dd2177fee303c89d123bdb544f`.

Os números indicam dependências lógicas, não uma garantia de aplicação direta e integral nessa branch. As árvores `5210e705` e `74037602` são árvores locais de composição, não commits publicados. Os blobs de contexto dos patches identificam os pontos de encaixe; caso essas árvores não estejam disponíveis, será necessário reconstruir a composição com seus demais responsáveis.

## Editor

Os três patches seguintes são incrementais sobre um editor de aula de composição ainda ausente da base desta branch:

1. `05-editor-etapas.patch`: comunica a etapa de vídeo ou legenda; blob inicial `da8cccd`.
2. `06-editor-razoes.patch`: acrescenta razões seguras preservando a causa; exige o resultado anterior, blob `9b48656`.
3. `07-editor-tipo.patch`: identifica a falha de tipo de arquivo; exige o resultado anterior, blob `22bfc75`.

## Decisões e verificação pendentes

- Revisão de Tear sobre a conciliação do player e do aviso visual do #178.
- Validação manual da interação durante renovação de fonte e do trecho revisto imediatamente antes de uma busca. O histórico agregado de `played` deixa uma cauda sem comprovação exata; nenhum reenvio automático foi proposto.
- A invalidação global existente na mudança de situação pode reemitir URLs. O resultado de avanço não contém o progresso completo do curso consumido pelo sumário; a estratégia de atualização desse consumidor permanece para coordenação.
- A verificação integral e o roteiro manual da composição de produto devem ser executados na base conciliada com o Worker corrigido. Os patches preservam causas de falhas e não incluem dados de execução de alunos.
