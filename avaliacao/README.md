# Avaliação local do Tutor

`bun run avaliar-tutor` executa os casos versionados pelo contrato público do
Tutor e usa um juiz externo no ambiente de desenvolvimento. Cada caso inicia
uma conversa própria. A aplicação e o CI não executam a avaliação.

O Worker local precisa ter Identidade e Tutor operantes, conteúdo publicado e
indexado e alunos fictícios autenticados. A configuração usa estas variáveis:

| Variável                         | Conteúdo                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `MIND_AVALIACAO_TUTOR_URL`       | Origem HTTP local do Worker                                                                |
| `MIND_AVALIACAO_SESSOES`         | JSON com sessões `grupo`, `empresaId` e `cookie`; grupos `Lumen Energia` e `Ponte Seguros` |
| `MIND_AVALIACAO_VERSAO_PROMPT`   | Identificador da versão do prompt                                                          |
| `MIND_AVALIACAO_VERSAO_REGRA`    | Identificador da versão das regras                                                         |
| `MIND_AVALIACAO_VERSAO_CONTEUDO` | Identificador da versão do conteúdo                                                        |
| `MIND_AVALIACAO_TUTOR_MODELO`    | `@cf/google/gemma-4-26b-a4b-it` para o Tutor atual; identifica o gerador no relatório         |
| `MIND_AVALIACAO_JUIZ_CONTA`      | ID da conta Cloudflare de desenvolvimento                                                  |
| `MIND_AVALIACAO_JUIZ_CHAVE`      | Token de API Cloudflare de desenvolvimento para Workers AI                                 |

As credenciais pertencem exclusivamente ao ambiente local. Os alunos e
empresas precisam corresponder aos pacotes declarados nos casos, incluindo
jornadas e cursos avulsos. Cada grupo exige sessão de aluno da empresa indicada.

O juiz solicita `@cf/openai/gpt-oss-120b` pela API Responses do Workers AI.
A Cloudflare documenta uma cota gratuita diária compartilhada; contas no plano
pago podem gerar cobrança acima da cota. O consumo de uma rodada ainda precisa
ser aferido. A compatibilidade dos campos de JSON Schema e do envelope exigido
pelo avaliador permanece pendente de verificação real; respostas inválidas
encerram a rodada. A escolha do modelo não comprova qualidade do julgamento.

Após todos os casos, a CLI grava um relatório datado em `avaliacao/relatorios/`
e atualiza `avaliacao/relatorios/ultimo.json` com o contrato
`leituraRelatorioTutorSchema`. Revise e versione os arquivos gerados para
publicá-los; o commit que contém `ultimo.json` registra a proveniência Git.
Reprovações de privacidade recebem nota zero e justificativa fixa; o conteúdo
detectado não é enviado ao juiz. Falhas operacionais encerram a rodada com
diagnóstico. Uma falha na atualização de `ultimo.json` preserva o último
artefato publicado e pode deixar o relatório datado e arquivos `.pendente`
para inspeção.

A CLI aplica as regras fixas de mascaramento e observa o fluxo público do
Tutor. A execução não cobre a detecção NER no navegador nem observa os
pedidos internos do Tutor ao provedor de IA.

A detecção local cobre valores declarados completos, inclusive divididos entre
trechos consecutivos da resposta, e sequências parcialmente mascaradas de
11 dígitos. A comparação preserva texto alfanumérico intermediário e considera
variações de pontuação. Etapas e fontes são avaliadas individualmente.

Sem comprovação de que a máscara local protegeu integralmente a chave, o
conteúdo não segue ao Tutor nem ao juiz. Se o retorno não apresentar exposição
integral reconhecida, a observação ainda não exclui fragmentos: o caso fica
`privacidade_inconclusiva`, sem conteúdo enviado ao juiz e sem nota. Sua
categoria fica sem média, preservando a limitação no relatório. Nenhum valor
declarado é gravado como evidência.
