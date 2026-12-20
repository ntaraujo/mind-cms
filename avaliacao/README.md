# Avaliação local do Tutor

`bun run avaliar-tutor` percorre os casos versionados e julga as respostas
do Tutor real. Não usa o mock, não roda no Worker ou no CI e não cria
contas, índices ou sessões. Cada caso abre uma conversa nova via contrato
público. O julgamento usa a Responses API da OpenAI, com modelo de
desenvolvimento escolhido explicitamente e sem retenção solicitada pela
ferramenta (`store: false`).

## Preparar o ambiente

1. Suba o Worker real de desenvolvimento em loopback, com Identidade e Tutor
   funcionais, conteúdo publicado/embeddings indexados e dados fictícios.
2. Obtenha sessões dos alunos demo autenticados. Use o grupo `padrao` com
   o catálogo completo, e sessões das empresas dos casos de isolamento:
   Aurora Papelaria (Flow + Focus) e Bússola Logística (Focus). A ferramenta
   verifica a empresa, o papel de aluno e o pacote real dos casos restritos.
   Se usar várias sessões no grupo padrão, use alunos distintos da mesma
   empresa e mesmo pacote. Reserve capacidade suficiente dentro do rate
   limit real do ambiente; a ferramenta não altera limites, espera a
   janela mudar nem faz retry oculto.
3. Disponibilize as variáveis abaixo **só no ambiente local**. Não copie
   tokens ou cookies para o Git, relatórios, logs ou comandos compartilhados.

| Variável                         | Conteúdo                                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MIND_AVALIACAO_TUTOR_URL`       | Origem do Worker real local, como `http://127.0.0.1:8787`                                                                                                                  |
| `MIND_AVALIACAO_SESSOES`         | Lista JSON de objetos `{ "grupo": "padrao", "empresaId": "<id>", "cookie": "<cabeçalho de sessão>" }`. Use o nome exato da empresa para cada um dos dois grupos restritos. |
| `MIND_AVALIACAO_VERSAO_PROMPT`   | Identificador da revisão de prompt em execução                                                                                                                             |
| `MIND_AVALIACAO_VERSAO_REGRA`    | Identificador da revisão das regras do Tutor em execução                                                                                                                   |
| `MIND_AVALIACAO_VERSAO_CONTEUDO` | Identificador da revisão indexada do conteúdo/FAQ                                                                                                                          |
| `MIND_AVALIACAO_TUTOR_MODELO`    | Modelo principal realmente configurado no Tutor                                                                                                                            |
| `MIND_AVALIACAO_JUIZ_MODELO`     | Identificador de modelo juiz mais forte que o Tutor, com saída estruturada                                                                                                 |
| `MIND_AVALIACAO_JUIZ_CHAVE`      | Chave de desenvolvimento para o juiz                                                                                                                                       |

## Ler o resultado

Só uma rodada completa escreve um relatório versionável em
`avaliacao/relatorios/`. Ele contém data, versões declaradas, nota e
justificativa do juiz por caso, modelo retornado e cobertura das sete
categorias. Revise o relatório antes de versioná-lo. Ele não grava texto
de aluno, resposta bruta, cookie ou chave. Falha de configuração, sessão,
privacidade, resposta ou juiz termina com código diferente de zero, sem
publicar relatório fechado ou repetir a tentativa.

O diagnóstico informa a etapa, a categoria e o identificador fictício do caso
quando disponíveis, além de códigos de sistema ou status HTTP conhecidos.
Mensagens e dados brutos das causas não são impressos.

O comando aplica as regras fixas de máscara do contrato antes de chamar
o Tutor real e verifica se os dados declarados nos casos aparecem no
tráfego observável pela CLI. O Tutor executa a máscara do servidor no
fluxo normal. Isso **não** prova a detecção NER/WebAssembly do navegador
nem observa pedidos internos do Tutor ao provedor de IA. A verificação
desses limites não é substituída por uma nota do juiz.
