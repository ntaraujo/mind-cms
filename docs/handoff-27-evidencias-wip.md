# Evidências pendentes de entrega — #27

Registro de trabalho em andamento, preparado em 21/12/2026 a partir de análises documentais e notas de integração. A entrega, os custos efetivos e o funcionamento hospedado dependem de confirmação no candidato final. As decisões e os pareceres publicados permanecem nas issues [#27](https://github.com/ntaraujo/mind-cms/issues/27), [#89](https://github.com/ntaraujo/mind-cms/issues/89) e [#109](https://github.com/ntaraujo/mind-cms/issues/109).

## Hospedagem e origem

A revisão de topologia e a decisão pendente sobre `workers.dev` estão registradas em [#27, revisão de hospedagem](https://github.com/ntaraujo/mind-cms/issues/27#issuecomment-7911374712) e [#27, origem gerenciada](https://github.com/ntaraujo/mind-cms/issues/27#issuecomment-7921064254). O aceite precisa associar uma origem HTTPS ao candidato e conferir, no fluxo autorizado, sessão, cookies, RPC, leitura privada de mídia, expiração, Range e CORS do PUT direto ao armazenamento. A leitura de mídia e o PUT têm fronteiras de origem distintas.

O shell no servidor e a hidratação do cliente são verificações separadas. O histórico descreve dados de rotas no navegador; a presença de shell renderizado no servidor, por si, não demonstra carregamento de dados no servidor.

## Custos e medição

As franquias são limites de uso, sujeitos a alteração e consumo compartilhado. A [documentação de preços do Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) descreve acompanhamento agregado em neurônios; uma diferença entre leituras do painel só identifica a rodada quando os demais usos do período são conhecidos. Falhas e rodadas interrompidas também podem consumir recursos.

A documentação do [Clef-flash](https://developers.cloudflare.com/workers-ai/models/clef-flash/schema-output.json) inclui contadores de entrada e saída na resposta. A presença de contadores no [schema síncrono do Llama](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/sync-output.json) não comprova sua disponibilidade no streaming; o [schema de streaming](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/streaming-output.json) consultado descreve um fluxo binário. Para o juiz pela [interface Responses](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/), a disponibilidade e a semântica dos contadores e do limite de saída permanecem por demonstrar.

Quando houver medição autorizada, registrar separadamente contadores efetivamente recebidos, estimativas calculadas a partir de preços públicos, consumo agregado e eventual cobrança. Qualquer instrumentação adicional e política de retenção seguem decisão própria; evidências devem conter somente metadados autorizados. A comparação de modelos e orçamento do juiz permanece na [#20](https://github.com/ntaraujo/mind-cms/issues/20).

## Fila e liberação

As obrigações de consumidores e o risco de confirmação por omissão estão no histórico da [#89](https://github.com/ntaraujo/mind-cms/issues/89#issuecomment-7917677899). A proposta de composição versionada por fato e os limites de desfecho e publicação estão na [#109](https://github.com/ntaraujo/mind-cms/issues/109#issuecomment-7915621565). Essas referências delimitam propostas e pendências; a ligação declarativa de um consumidor exige evidência própria de processamento, autorização e desfecho.

O planejamento da ativação deve considerar mensagens e eventos persistidos no formato anterior, inclusive a fila de mensagens mortas, conforme [pré-condição da #27](https://github.com/ntaraujo/mind-cms/issues/27#issuecomment-7898212606). Uma fila só pode entregar mensagens que recebeu; a janela entre commit do fato raiz e primeiro envio requer decisão e evidência próprias.

## Roteiro curto proposto para avaliação

Pré-requisitos: candidato integrado em HTTPS, contas fictícias entregues por canal privado, dados de demonstração coerentes e acervo publicado e indexado. Os resultados abaixo são expectativas para comprovação posterior.

1. **Aluno:** entrar, abrir um curso em andamento, concluir uma aula textual pendente, conferir progresso e perguntar ao Tutor sobre a aula; conferir a fonte da resposta e uma recusa por falta de base.
2. **Administração da empresa:** entrar com o perfil próprio, conferir indicadores e definições do período, e consultar matrícula e progresso de um aluno da empresa.
3. **Plataforma:** criar curso, módulo e aula fictícios, salvar e publicar; incluir o curso no pacote da empresa de demonstração e conferir sua presença no catálogo do aluno autorizado.

O roteiro curto depende do funcionamento integrado do Tutor, dos papéis e da publicação. O aceite integral da [#27](https://github.com/ntaraujo/mind-cms/issues/27) inclui capturas em larguras móvel e desktop, ordens alternativas, revisão independente e verificação integral de tipos.

## Critérios para registrar evidência

Para cada cenário, registrar candidato, data, perfil, resultado e referência de evidência segura. Distinguir sucesso, falha e cenário não executado, com sua dependência. Para PWA, registrar a instalação em aparelho físico separadamente da emulação.

Capturas devem mostrar somente superfícies seguras. Credenciais, cookies, códigos de acesso, URLs assinadas e conteúdo privado de aluno ficam fora das imagens e dos registros. Se uma superfície segura não demonstrar o resultado, registrar a limitação e usar evidência sanitizada adequada.

Esta nota não constitui autorização de deploy, acesso a contas, carga, limpeza, QA ou alteração de infraestrutura.
