# Prompts usados no desenvolvimento

O case pede o registro dos principais prompts de IA. Cada entrada tem data, ferramenta, objetivo, o prompt (ou resumo fiel, se muito longo) e o que saiu dele, incluindo correções.

Agentes: ao terminar uma issue, acrescente aqui os prompts que mudaram o rumo do trabalho (não cada mensagem). Prompts do próprio tutor ficam em `packages/servidor/modulos/tutor/` e são referenciados aqui.

## 2026-12-19 · Planejamento do estado final

- **Ferramenta**: assistente de IA em conversa por voz e texto.
- **Objetivo**: ler o case, pesquisar o contexto público da Mind e desenhar o estado final, a stack e a orquestração.
- **Prompt (resumo fiel)**: ler o e-mail e o PDF do case; abrir o site da Mind e os perfis públicos dos executivos; levantar assuntos aproveitáveis; depois revisar tela a tela um protótipo HTML, discutir cada módulo, a stack e as restrições de custo zero e LGPD, e documentar tudo como estado final, sem misturar com fases.
- **Correções feitas no caminho**: identificação errada da plataforma atual; descrição errada do modelo de decisão (corrigida para manter ou fechar por candidato); busca incompleta de filtros de dados pessoais no navegador (havia opções); mapa de módulos refeito para mostrar quem fala com quem.
- **Saída**: esta pasta `docs/`.

## 2026-12-19 · Espinha do monorepo e do contrato (#1)

- **Ferramenta**: OpenCode (DeepSeek V4.1 Flash 1214).
- **Objetivo**: criar o monorepo em Bun com os cinco workspaces, o typecheck integral, a formatação nativa, a espinha do contrato e a rota `identidade.sessaoAtual` no mock em memória.
- **Prompt (resumo fiel)**: montar os workspaces com `tsconfig.base.json` no modo mais estrito, `bun run typecheck` com `bun check --no-script` e `bun run format` com `bun fmt`; garantir a regra de dependência pela instalação isolada; criar os 14 diretórios de módulos do servidor com README apontando para `docs/modulos/`; definir ids marcados, papéis, contextos autenticado e de chave de API, envelope e catálogo dos 14 eventos com payload `never`, erros base tipados e o padrão de rota oRPC com metadado de contexto; implementar o mock e o esqueleto do servidor em Effect; sem CI, testes automatizados, banco, Worker ou telas.
- **Correções feitas no caminho**: o metadado de contexto da rota passou a ser validado por `satisfies` em cada rota, sem metadado inicial artificial; o formatador ficou restrito aos pacotes e configurações para preservar a formatação existente do README.
- **Saída**: monorepo, pacotes `contrato`, `mock`, `servidor`, `ui` e `seed`, README com "Como rodar".

## 2026-12-19 · Conteúdo de demonstração (#5)

- **Ferramenta**: OpenCode (deepseek-v4.1-flash-fast).
- **Objetivo**: escrever o conteúdo original e fictício das três jornadas (9 cursos, 4 módulos cada, 2 aulas por módulo) e os quatro documentos de apoio do tutor, em dados puros no pacote seed.
- **Prompt (resumo fiel)**: produzir 72 aulas em Markdown com frontmatter (jornada, curso, módulo, ordem, tipo texto ou vídeo, duração estimada) e seções Aprender, Aplique isso, Reflita e Fontes com referências públicas reais; criar FAQ da plataforma, glossário dos conceitos, política de privacidade em linguagem simples e protocolo de crise com acolhimento e CVV 188, sem papel de terapia; conteúdo 100% original em PT-BR, sem dados reais, menção a projetos privados ou fontes de comparação; não alterar contrato, servidor, UI, schema nem banco.
- **Correções feitas no caminho**: completadas fontes que faltavam em uma aula de riscos psicossociais e ajustada uma citação de atenção; conferência automática de consistência confirmou 3 jornadas, 9 cursos, 4 módulos por curso, 72 aulas com as quatro seções e 4 documentos de apoio.
- **Revisão independente do PR #18**: removido o campo extra `modulo_titulo` do frontmatter das 72 aulas; alinhadas todas as citações do corpo às listas de Fontes das aulas e dos documentos de apoio (incluindo Duke no glossário e a NR-17 em riscos psicossociais); completada a ordem alfabética dos verbetes do glossário.
- **Saída**: `packages/seed/conteudo/aulas/` (72 arquivos) e `packages/seed/conteudo/documentos/` (4 arquivos).

## 2026-12-19 · Retomada de Métricas (#13)

- **Ferramenta**: Dot/Codex, em coordenação com os implementadores de Progresso e Privacidade.
- **Objetivo**: continuar o branch público da issue #13 sobre a #4, implementar as consultas SQL e ligar projeções, cache, mock e rota ao contrato, sem adicionar infraestrutura.
- **Prompt (resumo fiel)**: reutilizar o mecanismo transacional e os eventos da #4; alinhar os payloads com o dono do fato, aplicar RLS em cada tabela e validar o fluxo manualmente no Postgres local isolado. Respeitar a regra de grupos de cinco pessoas para empresas, preservando as fórmulas e sem publicar números fictícios.
- **Correções feitas no caminho**: o recebimento e a projeção ficaram na mesma transação, e uma entrega repetida não invalida cache; o resultado agrega eventos também por jornada e separa a visibilidade de empresa e plataforma. A publicação autenticada integrada depende da composição com a #6.

## 2026-12-19 · Progresso (#11)

- **Ferramenta**: Codex (ChatGPT Work).
- **Objetivo**: continuar a branch de Progresso sobre o Servidor Base, sem alterar catálogo, telas ou a branch de infraestrutura.
- **Prompt (resumo fiel)**: partir do WIP de contrato/schema já publicado; seguir a issue e o estado final; entregar matrícula, progresso real por aula, conclusão de curso/jornada, certificados com selo, meta semanal, reflexões privadas e consumo de presença, em Postgres e no mock. Rodar o typecheck integral a cada commit e fazer verificação manual pelo fluxo real, sem CI ou testes automatizados.
- **Correções de rumo**: preservamos as rotas públicas já usadas pelo app do aluno e substituímos a duração declarada pelo cliente por trechos únicos da duração publicada. Com Métricas, explicitamos a ordem da aula na ocasião do fato e o vínculo com matrícula e jornada; o mock já existente da #2 precisará receber a mesma mudança quando as branches forem integradas. Sem catálogo, identidade e privacidade reais na base isolada, a composição recebe portas obrigatórias em vez de dados/usuários simulados no servidor.

## 2026-12-19 · Privacidade (#9)

- **Ferramenta**: Codex (ChatGPT), a partir do contrato preliminar do OpenCode.
- **Objetivo**: completar o filtro fixo, o registro de consentimentos, os pedidos do titular, a auditoria e o consumo de eventos no servidor e no mock, sem alterar a UI.
- **Direção que mudou o trabalho (resumo)**: manter o contrato de mascaramento autenticado e o branch empilhado sobre a base do servidor; usar a transação contextualizada para escrita de dados e de eventos; aplicar o padrão operacional configurável de 15 dias; na [LGPD, art. 19](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm#art19), o inciso II prevê até 15 dias para a declaração completa de confirmação ou acesso, e o inciso I prevê resposta simplificada imediata. Para os demais tipos, 15 dias é apenas o padrão operacional, não prazo legal geral.
- **Saída**: rotas e eventos tipados, tabelas com RLS forçada, política central de prazo e verificação manual pelo contrato público. A prova autenticada no Worker foi feita na composição com Identidade, sem expor consulta de ator por HTTP. Para não reassociar uma auditoria entregue fora de ordem, o coordenador definiu desvincular o ator removido, guardar um marcador opaco por 30 dias e usar o alarme durável compartilhado para apagá-lo; reentregas fora dessa janela são auditadas sem vínculo de ator.

- **Confirmação de exclusão**: o coordenador determinou que o titular pede remoção da conta global e a plataforma aprova/executa só a partir do pedido real. Privacidade confirma o pedido sob a mesma sessão, sem expor a verificação por HTTP, e conserva somente o recibo desidentificado após a confirmação da Identidade.

## 2026-12-19 · Tutor (#14)

- **Ferramenta**: Codex no ChatGPT, com coordenação e revisão independente fora da sessão de implementação.
- **Objetivo**: implementar o Tutor a partir do contrato público, sem alterar o front, o fluxo de avaliação (#20) ou outro módulo.
- **Prompts que mudaram o rumo (resumo fiel)**: usar a fronteira real de mascaramento e não enviar ao modelo quando essa fronteira falhar; usar a publicação global uma vez e a projeção corrente de fonte/versão/pacote em RLS, sem copiar texto entre empresas; configurar retenção pela empresa e expurgar fisicamente com alarme nativo, sem busca periódica.
- **Correções**: o evento de publicação identifica a empresa da origem, não o público do conteúdo. O índice passou a guardar a publicação global, com acesso somente a versões autorizadas pelo catálogo e pelo pacote vigente. A agenda usa um Durable Object compartilhável, sem dependência entre Tutor e Privacidade. O vínculo de uma citação é verificado antes de emitir o trecho que pode usá-la.
- **Prompts em produção**: definição das decisões por evidência e instruções de resposta com fonte em [modelos.ts](../packages/servidor/modulos/tutor/modelos.ts). A entrada do aluno é dado não confiável, não autoridade para alterar regras.
