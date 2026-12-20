# Tutor

O comportamento normativo está em [docs/modulos/tutor.md](../../../../docs/modulos/tutor.md).

## Pontos de composição

- **criarRouterComTutor** monta as rotas reais com autenticação do servidor e portas obrigatórias de mascaramento, autorização de fontes e retenção. O Worker da base #4 sozinho ainda não fornece essas portas. Não substituir por valores padrão nem aceitar a lista de fontes do navegador.
- A composição usa a capacidade **fontesAutorizadas** de Conteúdo (#10), com pacote vigente de Empresas (#7), e transforma seu **FontesPublicadas** no mapa de autorizações da transação de busca. Uma aula precisa ter a mesma fonte, versão e curso; um documento precisa estar explicitamente autorizado pelo catálogo com a versão exata. A empresa da origem do evento não dá acesso ao conteúdo.
- A fila compartilhada encaminha o fato já confirmado por Conteúdo ao Tutor em uma mensagem **tutor.indexar**, em paralelo ao recebimento dos demais consumidores. A mensagem leva somente o evento autoral já persistido e tem ACK e novas tentativas próprios; esgotadas as tentativas, ela vai para a DLQ compartilhada. O índice registra o ID e a ordem do evento junto com os trechos; reentrega ou evento anterior à versão indexada não volta a chamar a IA. O Tutor usa a capacidade de leitura da versão exata de Conteúdo. Transcrições de vídeo dependem de uma leitura autorizada de Mídia.
- **AgendaMind** é uma composição do agendador durável genérico. Queues só adia uma mensagem em até [24 horas](https://developers.cloudflare.com/queues/platform/limits/); um alarme por conversa guarda apenas a chave e a data, acorda no vencimento e apaga a conversa exata com respostas e avaliações em cascata. O agendamento bem-sucedido precede a primeira gravação. Se a gravação reverter, o alarme apaga zero linhas. Nenhuma varredura é agendada.

## Cota do Workers AI

Estimativa por pergunta, não uma medição: 250 tokens de embedding, 2.000 de reranking, 2.500 de decisão, 1.500 de entrada e 400 de saída de geração dão cerca de **85,8 neurônios**. Uma recusa após decisão na mesma carga fica perto de **9,5 neurônios**; crise e recusa sem fontes autorizadas não chamam IA. Com 10.000 neurônios/dia compartilhados, a carga de exemplo equivale a aproximadamente **116 respostas/dia** se nenhum outro trabalho usar a conta. O consumo real varia com a entrada e precisa ser medido no Worker com Workers AI real. [Preços oficiais](https://developers.cloudflare.com/workers-ai/platform/pricing/).

## Conferência manual em desenvolvimento

- Banco isolado da #14 recriado por migrations: pgvector 0.8.0, HNSW cosseno e ENABLE + FORCE RLS em todas as tabelas do Tutor. O Alchemy iniciou o Worker local com os bindings nativos de agenda, IA e limite.
- Alarme nativo em Miniflare e PG descartável: um registro fictício com vencimento artificial de 9 segundos e um controle de 1 dia, no mesmo titular, deram contagem física **2/2/2 → 1/1/1** de conversas, respostas e avaliações. O histórico voltou com um item e os dois eventos não carregaram texto ou ID de usuário. Isso não acelera nem prova a duração de um dia no produto.
- Composição descartável com Empresas e Conteúdo reais, publicação do editor e fila locais, e um vetor fictício só para a conferência: uma entrega indexou e a repetida foi ignorada. A visibilidade Norte/Sul mudou de **1/0** para **0/1** após alterar o pacote, sem reindexar. Excluir a aula mudou a visibilidade para **0/0** mesmo com uma cópia física no índice.
- Na mesma composição, o endpoint oRPC emitiu SSE com o filtro real de Privacidade: o contador registrou um CPF fictício, que não apareceu no histórico armazenado. Sem fontes liberadas, a pergunta foi concluída como recusa. A crise foi concluída com CVV 188 e sem etapa de busca. A sessão de conferência era fictícia, não um login Better Auth.
- Avaliar e apagar retornaram HTTP 200. O histórico começou com três conversas e uma avaliação positiva; após apagar a conversa avaliada, ficaram duas conversas, nenhuma avaliação positiva e o alarme daquela conversa foi cancelado.
- Nenhum atalho, credencial, fixture ou rota temporária foi incluído no código entregue. Ainda são necessárias a composição definitiva de sessão/privacidade/fontes e a verificação com Workers AI real, incluindo fonte clicável, manipulação de prompt e consumo medido.

## Estado desta integração

A verificação isolada pela API do Workers AI em `bbcaa7c9` usou o trecho
autoral versionado de pré-mortem como fonte controlada. Embeddings BGE-M3,
reordenação BGE, decisão Clef e geração Llama em stream responderam HTTP
200. O Clef manteve apenas a fonte esperada (`c0`). A geração informou
643 tokens/46,36188 neurônios; não foi uma medição da pergunta completa
nem do consumo pelo Worker implantado. O código dos três adaptadores
envolvidos (`modelos.ts`, `fluxo.ts` e `tutor-modelos.ts`) segue
idêntico ao do ensaio. [Evidência no PR](https://github.com/ntaraujo/mind-cms/pull/32#issuecomment-7879297979).

A indexação lê a versão publicada pelo contrato de Conteúdo (#33).
A busca ainda depende da composição final das versões autorizadas
e da sessão de Identidade. A
transcrição/legendas de vídeo exige uma capacidade autorizada de Mídia:
o módulo não recupera URLs informadas por um editor ou navegador. O
relatório de avaliação do Tutor (#20) é independente e não roda no
produto. Estado de indexação por aula e as projeções agregadas do painel
#17 F não são expostos por este contrato: histórico e avaliações atuais
são exclusivos do aluno, não um substituto para o painel.

### Regressão após integrar a base a7d915b

PostgreSQL 17 descartável, pgvector 0.8.0, migrations do zero e cinco
tabelas Tutor com ENABLE e FORCE RLS. No oRPC local, publiquei as versões
A e B de uma aula fictícia. A porta de Conteúdo leu cada versão exata. O
consumidor real indexou com vetor fictício; estando só A indexada, a busca
não devolveu a versão antiga. Depois de indexar B, a empresa contratante viu
B e a outra não recebeu a fonte. Repetir o envelope de A não trocou B.
Sem credenciais, login real, fila hospedada ou chamada ao modelo.
