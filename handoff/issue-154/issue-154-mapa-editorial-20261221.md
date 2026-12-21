# Issue 154 — mapa editorial para síntese

Fontes: central `issue-89-integracao-ca1`; roteiros externos `mind-roteiros-{flow,focus,mastery}-20261221`; JSON externo `issue-154-roteiros-producao-20261221.json`. Leitura estática em 21/12/2026. O coordenador adotou os 18 roteiros narrados revisados como fonte editorial dos WAVs e slides; `Aprender` permanece como conteúdo da aula.

## Mapa em ordem de processamento

Cada nome na coluna roteiro é relativo à pasta externa do pilar e termina em `.md`. A coluna slug é o nome efetivo de saída, sem prefixo do pilar.

| #   | Roteiro externo                              | Slug de saída                          | Falas externas |
| --- | -------------------------------------------- | -------------------------------------- | -------------: |
| 1   | flow-decisao-sob-pressao-01                  | decisao-sob-pressao-01                 |              6 |
| 2   | flow-decisao-sob-pressao-07                  | decisao-sob-pressao-07                 |              6 |
| 3   | flow-foco-e-atencao-no-trabalho-hibrido-01   | foco-e-atencao-no-trabalho-hibrido-01  |              6 |
| 4   | flow-foco-e-atencao-no-trabalho-hibrido-07   | foco-e-atencao-no-trabalho-hibrido-07  |              6 |
| 5   | flow-conversas-dificeis-01                   | conversas-dificeis-01                  |              6 |
| 6   | flow-conversas-dificeis-07                   | conversas-dificeis-07                  |              6 |
| 7   | focus-significado-no-trabalho-01             | significado-no-trabalho-01             |              4 |
| 8   | focus-significado-no-trabalho-07             | significado-no-trabalho-07             |              5 |
| 9   | focus-produtividade-sustentavel-e-burnout-01 | produtividade-sustentavel-e-burnout-01 |              5 |
| 10  | focus-produtividade-sustentavel-e-burnout-07 | produtividade-sustentavel-e-burnout-07 |              5 |
| 11  | focus-riscos-psicossociais-no-trabalho-01    | riscos-psicossociais-no-trabalho-01    |              5 |
| 12  | focus-riscos-psicossociais-no-trabalho-07    | riscos-psicossociais-no-trabalho-07    |              5 |
| 13  | mastery-seguranca-psicologica-na-pratica-01  | seguranca-psicologica-na-pratica-01    |              5 |
| 14  | mastery-seguranca-psicologica-na-pratica-07  | seguranca-psicologica-na-pratica-07    |              5 |
| 15  | mastery-feedback-erro-e-aprendizagem-01      | feedback-erro-e-aprendizagem-01        |              5 |
| 16  | mastery-feedback-erro-e-aprendizagem-07      | feedback-erro-e-aprendizagem-07        |              5 |
| 17  | mastery-accountability-sem-medo-01           | accountability-sem-medo-01             |              5 |
| 18  | mastery-accountability-sem-medo-07           | accountability-sem-medo-07             |              5 |

O inventário estático das aulas com `tipo: vídeo` contém exatamente esses 18 nomes com prefixo; há um arquivo externo por aula. A ordem deriva de `jornadas.md`, campo `ordem` dos cursos e ordenação dos nomes de arquivos, conforme `packages/mock/scripts/gerar-videos.ts:48-104`. As posições 01 e 07 são nomes de aula, não índices de fala.

## Fonte de produção e consumidores restantes

`gerar-videos.ts:106-150` recebe o JSON pelo argumento `roteiroArquivo`, valida os 18 slugs e a ordem dos índices e seleciona os roteiros pelo slug. Nas linhas 199–219 associa `narracao` ao WAV `<slug>/<índice em quatro dígitos>.wav`; usa `titulo` como texto de slide e `narracao` na cronologia de legendas. O campo `visual` é validado como texto preenchido, porém a composição nas linhas 224–248 desenha título, rótulo e barras; a orientação visual não é materializada como ilustração. Estas são conclusões de leitura estática; o gerador não foi executado e a conformidade visual e audiovisual continua por verificar.

`roteiroDe` continua em `packages/mock/src/dados/catalogo.ts:281`: extrai frases de `Aprender`. O resultado alimenta `AulaCatalogo.roteiro` e a duração inicial do bloco de vídeo como quantidade de frases vezes sete segundos (`catalogo.ts:291,336`); esta estimativa antiga não representa áudio medido. `packages/mock/src/conteudo-dados.ts:250-260` propaga esse roteiro para aula publicada quando a identidade e duração do bloco conferem. `packages/mock/src/tutor-fontes.ts:39-47` usa as frases como trechos citáveis do bloco de vídeo. `packages/mock/src/index.ts:3` reexporta a função; a busca textual no repositório encontrou esses usos diretos. Assim, os trechos atribuídos ao vídeo pelo tutor podem diferir da narração editorial adotada. Os comentários em `catalogo.ts:38,56` ainda descrevem o vínculo antigo com o gerador.

Exemplo: `flow-foco-e-atencao-no-trabalho-hibrido-07` possui nos slides externos 5 e 6 a aplicação e a reflexão; o `roteiroDe` seleciona apenas `Aprender`. Em `focus-significado-no-trabalho-01` o slide externo 4 inclui aplicação e reflexão; `roteiroDe` segue selecionando as frases de `Aprender`. As aulas preservam título, texto, atividades e seção `Fontes`: `catalogo.ts:265-280,294-322` usa esses campos para blocos e identidade. Os Markdown externos preservam título da aula, títulos de slides, orientações e bibliografia; o JSON conserva títulos de slides, orientações e falas, mas não contém título da aula nem bibliografia. Preservar as fontes completas ao distribuir o material e manter o vínculo por slug.

Os roteiros externos declaram duração estimada entre 3min10s e 3min30s, incluindo pausas; os frontmatters das aulas trazem suas próprias estimativas. São estimativas editoriais distintas da medição efetiva de áudio e vídeo. O JSON preserva 95 falas e não inclui duração. Duração, faixas e sincronia dos arquivos finais continuam sem medição; o mapa de durações depende dessa medição e da regra aprovada na #26.

## Correções editoriais presentes na central

- `flow-foco-e-atencao-no-trabalho-hibrido-07.md:18`: “teoria da restauração da atenção, apresentada por Stephen Kaplan (1995)”; referência Kaplan 1995 na linha 40. O roteiro externo slide 3 usa “apresentada por Stephen Kaplan” e sua análise explicita a contribuição conjunta anterior de Kaplan e Kaplan em 1989. A redação central está alinhada à do roteiro.
- `focus-significado-no-trabalho-01.md:18`: as quatro necessidades do modelo de Baumeister são propósito, valor, eficácia e valor próprio positivo; Stillman e colegas investigam separadamente exclusão social e significado. A bibliografia está nas linhas 40–41; o slide 3 externo e a análise editorial registram a mesma distinção.
- Ambos os arquivos centrais aparecem modificados no `git status`; preservar trabalho existente e conferir o diff integral antes de qualquer integração. A leitura não estabelece autoria ou aprovação das alterações.

## Créditos bibliográficos por aula

Conferência documental entre `Fontes` das aulas centrais e `Fontes`/`Referências` dos roteiros externos: cada referência abaixo aparece em ambas as fontes. Os nomes abreviados nesta tabela servem de índice; as referências completas permanecem nos documentos de origem.

| Aula (prefixo e slug)                        | Créditos presentes nas duas fontes                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| flow-decisao-sob-pressao-01                  | Kahneman 2011; Klein 1998; Gross 1998; David 2016                                        |
| flow-decisao-sob-pressao-07                  | Duke 2018; Kahneman 2011                                                                 |
| flow-foco-e-atencao-no-trabalho-hibrido-01   | Mark 2023; Jha, Krompinger e Baime 2007                                                  |
| flow-foco-e-atencao-no-trabalho-hibrido-07   | Sonnentag 2001; Kaplan 1995; Mark 2023                                                   |
| flow-conversas-dificeis-01                   | Stone, Patton e Heen 2010; Patterson e colegas 2011; Brown 2018                          |
| flow-conversas-dificeis-07                   | Stone, Patton e Heen 2010; Patterson e colegas 2011; Fisher, Ury e Patton 2011; Ury 1991 |
| focus-significado-no-trabalho-01             | Wrzesniewski e colegas 1997; Frankl 1959; Baumeister 1991; Stillman e colegas 2009       |
| focus-significado-no-trabalho-07             | Schwartz 1992; Wrzesniewski e colegas 1997                                               |
| focus-produtividade-sustentavel-e-burnout-01 | Hansen 2018; Amabile e Kramer 2011; OMS 2022                                             |
| focus-produtividade-sustentavel-e-burnout-07 | McKeown 2014; Hansen 2018; Fisher, Ury e Patton 2011                                     |
| focus-riscos-psicossociais-no-trabalho-01    | OMS 2022; ISO 45003:2021; Brasil, NR-17                                                  |
| focus-riscos-psicossociais-no-trabalho-07    | OMS 2022; ISO 45003:2021; Karasek e Theorell 1990                                        |
| mastery-seguranca-psicologica-na-pratica-01  | Edmondson 1999 e 2018; Clark 2020                                                        |
| mastery-seguranca-psicologica-na-pratica-07  | Edmondson 1999; Kahn 1990                                                                |
| mastery-feedback-erro-e-aprendizagem-01      | Scott 2017; Stone e Heen 2014; Brown 2018                                                |
| mastery-feedback-erro-e-aprendizagem-07      | Edmondson 1999; Brown 2018; Catmull e Wallace 2014                                       |
| mastery-accountability-sem-medo-01           | Lencioni 2002; Edmondson 2018; Brown 2018                                                |
| mastery-accountability-sem-medo-07           | Amabile e Kramer 2011; Ryan e Deci 2000; Scott 2017                                      |

### Lacunas e limites

- O JSON de produção não transporta bibliografia, créditos, título da aula ou licença. O gerador verificado não desenha referências: é necessária uma decisão de apresentação dos créditos e um vínculo durável aos documentos com referências antes da distribuição.
- Alguns roteiros abreviam títulos, edição, editora, local, volume ou número presentes nas aulas; por exemplo, `mastery-accountability-sem-medo-01` abrevia subtítulos dos três livros. Preservar os registros completos das aulas para identificação bibliográfica.
- NR-17 aparece sem data ou versão específica na aula e no roteiro `focus-riscos-psicossociais-no-trabalho-01`; conferir a edição pertinente antes de invocar requisitos normativos. A tabela compara créditos presentes, sem comprovar conteúdo científico, exatidão de edição, licença ou autorização de distribuição das obras.
- A correção Kaplan cita o trabalho anterior conjunto de 1989 na análise externa, porém a referência bibliográfica formal da aula e do roteiro lista o artigo individual de 1995. Caso se apresente a afirmação histórica de 1989, incorporar a identificação bibliográfica apropriada por decisão editorial.
- A identificação do modelo/voz, fonte tipográfica, recursos visuais, licenças e autorizações de produção e distribuição ainda precisa de evidência vinculada aos artefatos, conforme a #154. A gravação da live é separada e não está neste inventário.

## Privacidade das atividades

As atividades podem pedir anotações pessoais, compromissos e percepções sobre saúde, trabalho ou colegas. Tratar respostas como privadas; usar exemplos fictícios para composição, demonstração e registros de produção, sem reproduzir respostas reais, nomes ou relatos identificáveis. A reflexão bruta nunca é visível para a empresa; agregados seguem o mínimo de cinco pessoas (`docs/modulos/privacidade.md:25-29`). O roteiro de segurança psicológica 07 também alerta que comentários e recortes pequenos podem identificar participantes: apresentar somente informações que preservem identidades.

## Pendências de integração

Reconciliar os consumidores restantes de `roteiroDe`, a duração do bloco e as fontes citáveis do tutor com a narração adotada, respeitando responsabilidades e decisões das issues pertinentes. Preservar títulos, referências originais e correções editoriais. Verificar separadamente tratamento da orientação `visual`, direitos, medição, legendas e sincronia pelo fluxo autorizado; esta leitura não comprova execução, qualidade ou produção audiovisual.
