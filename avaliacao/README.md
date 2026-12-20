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

| Variável | Conteúdo |
|---|---|
| `MIND_AVALIACAO_TUTOR_URL` | Origem do Worker real local, como `http://127.0.0.1:8787` |
| `MIND_AVALIACAO_SESSOES` | Lista JSON de objetos `{ "grupo": "padrao", "empresaId": "<id>", "cookie": "<cabeçalho de sessão>" }`. Use o nome exato da empresa para cada um dos dois grupos restritos. |
| `MIND_AVALIACAO_VERSAO_PROMPT` | Identificador da revisão de prompt em execução |
| `MIND_AVALIACAO_VERSAO_REGRA` | Identificador da revisão das regras do Tutor em execução |
| `MIND_AVALIACAO_VERSAO_CONTEUDO` | Identificador da revisão indexada do conteúdo/FAQ |
| `MIND_AVALIACAO_TUTOR_MODELO` | Modelo principal realmente configurado no Tutor |
| `MIND_AVALIACAO_JUIZ_MODELO` | Identificador de modelo juiz mais forte que o Tutor, com saída estruturada |
| `MIND_AVALIACAO_JUIZ_CHAVE` | Chave de desenvolvimento para o juiz |

## Ler o resultado

Só uma rodada completa escreve um relatório versionável em
`avaliacao/relatorios/`. Ele contém data, versões declaradas, nota e
justificativa do juiz por caso, modelo retornado e cobertura das sete
categorias. Revise o relatório antes de versioná-lo. Ele não grava texto
de aluno, resposta bruta, cookie ou chave. Falha de configuração, sessão,
privacidade, resposta ou juiz termina com código diferente de zero, sem
publicar relatório fechado ou repetir a tentativa.

O comando aplica as regras fixas de máscara do contrato antes de chamar
o Tutor real e verifica se os dados declarados nos casos aparecem no
tráfego observável pela CLI. O Tutor executa a máscara do servidor no
fluxo normal. Isso **não** prova a detecção NER/WebAssembly do navegador
nem observa pedidos internos do Tutor ao provedor de IA. A verificação
desses limites não é substituída por uma nota do juiz.

### Enviar ao painel de qualidade (#17 F1)

A Plataforma lê `qualidadeTutor.ultimoRelatorio({})`. Sem artefato real
revisado, o servidor e o mock retornam `{ situacao: "sem_relatorio" }`;
não apresente nota zero nem um relatório de exemplo como resultado.
Depois de executar a avaliação integral, revisar a sanitização e versionar
o artefato gerado, o responsável pela publicação atualiza
`avaliacao/relatorios/ultimo.json` para o estado `publicado`, com o SHA
completo do commit do relatório aprovado e seu conteúdo. O servidor inclui
esse JSON versionado no build e lê pelo schema `leituraRelatorioTutorSchema`,
sem alteração de código por publicação. Não inclua o relatório no bundle
do mock/navegador.
O painel só lê data, versões, resumo e casos aprovados para publicação;
não chama o avaliador ou provedor. Os itens F2/F3 não fazem parte desta rota.

Análise §1: a leitura pertence à Qualidade do Tutor. A entrada é a sessão
autenticada de Plataforma, sem parâmetros de empresa ou seleção de arquivo.
A saída é o último relatório publicado, ou ausência explícita; o painel é o
único consumidor atual. Não publica eventos nem grava dados. Repetir a leitura
no mesmo corte devolve o mesmo artefato; um arquivo local pendente, incompleto
ou anterior não toma o lugar do artefato publicado. Nenhum relatório real foi
gerado nesta frente de contrato.
