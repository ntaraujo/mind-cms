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

## 2026-12-19 · Privacidade (#9)

- **Ferramenta**: Codex (ChatGPT), a partir do contrato preliminar do OpenCode.
- **Objetivo**: completar o filtro fixo, o registro de consentimentos, os pedidos do titular, a auditoria e o consumo de eventos no servidor e no mock, sem alterar a UI.
- **Direção que mudou o trabalho (resumo)**: manter o contrato de mascaramento autenticado e o branch empilhado sobre a base do servidor; usar a transação contextualizada para escrita de dados e de eventos; aplicar o padrão operacional configurável de 15 dias; na [LGPD, art. 19](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm#art19), o inciso II prevê até 15 dias para a declaração completa de confirmação ou acesso, e o inciso I prevê resposta simplificada imediata. Para os demais tipos, 15 dias é apenas o padrão operacional, não prazo legal geral.
- **Saída**: rotas e eventos tipados, tabelas com RLS forçada, política central de prazo e verificação manual pelo contrato público. A prova autenticada no Worker foi feita na composição com Identidade, sem expor consulta de ator por HTTP. Para não reassociar uma auditoria entregue fora de ordem, o coordenador definiu desvincular o ator removido, guardar um marcador opaco por 30 dias e usar o alarme durável compartilhado para apagá-lo; reentregas fora dessa janela são auditadas sem vínculo de ator.

- **Confirmação de exclusão**: o coordenador determinou que o titular pede remoção da conta global e a plataforma aprova/executa só a partir do pedido real. Privacidade confirma o pedido sob a mesma sessão, sem expor a verificação por HTTP, e conserva somente o recibo desidentificado após a confirmação da Identidade.

## 2026-12-19 · Retomada de Métricas (#13)

- **Ferramenta**: Dot/Codex, em coordenação com os implementadores de Progresso e Privacidade.
- **Objetivo**: continuar o branch público da issue #13 sobre a #4, implementar as consultas SQL e ligar projeções, cache, mock e rota ao contrato, sem adicionar infraestrutura.
- **Prompt (resumo fiel)**: reutilizar o mecanismo transacional e os eventos da #4; alinhar os payloads com o dono do fato, aplicar RLS em cada tabela e validar o fluxo manualmente no Postgres local isolado. Respeitar a regra de grupos de cinco pessoas para empresas, preservando as fórmulas e sem publicar números fictícios.
- **Correções feitas no caminho**: o recebimento e a projeção ficaram na mesma transação, e uma entrega repetida não invalida cache; o resultado agrega eventos também por jornada e separa a visibilidade de empresa e plataforma. A publicação autenticada integrada depende da composição com a #6.

## 2026-12-19 · App do aluno contra o mock (#2)

- **Ferramenta**: Claude Code, numa sessão por voz e texto com o coordenador.
- **Objetivo**: construir o front de verdade do aluno, que vai ser iterado até a entrega, e não um mockup: login, Início, Catálogo, Jornada, Curso, Aula e Meu progresso, contra o mock.
- **Prompt do coordenador (resumo fiel)**: ler issues, docs e pacotes antes de escrever código; usar componentes do shadcn/ui instalados pela CLI, nunca feitos à mão; renderizar cada tela em 375 e 1280 px e revisar até ficar certo; nada na superfície do app pode falar em demonstração ou dados fictícios.
- **Revisão independente no meio do caminho (resumo fiel)**: o mock tinha um catálogo próprio em paralelo ao conteúdo da #5; o contrato não seguia o formato de rota da #4; faltavam reflexão escrita, matrícula, selo compartilhável, live ligada no card, ordem por prioridade e "esqueci a senha"; as barras coral e verde não passavam de 3:1.
- **Correções feitas no caminho**: o mock passou a ler o conteúdo da #5 (com os metadados de cursos e jornadas que faltavam) e o branch passou a partir da #4 com a main juntada; os blocos da aula seguem a ordem gravada, com id próprio e texto rico; os arquivos da Satoshi e os vídeos gerados não entram no repositório; mover o mock para um servidor HTTP e religar o SSR ficou para decisão do coordenador.
- **Saída**: rotas de conteúdo, progresso e recomendação no `contrato`; mock com matrícula, eventos do Progresso e origem de cada item do Início; app em `packages/ui`.
- **Revisão independente do PR #41 (resumo fiel)**: juntar a base atual da #4 sem force-push; o mock deve recusar jornada fora do pacote com NAO_ENCONTRADO e o catálogo não pode trazer jornada vazia; o certificado de jornada conta os cursos dela que estão no pacote da empresa, com a mesma régua no mock e na tela; ids de Métricas iguais aos de Empresas e do catálogo; sem `??` e `||` de valor padrão, inclusive nos componentes do shadcn; árvore de rotas sem `@ts-nocheck`; meta semanal na faixa inteira do contrato; foco visível no menu.
- **Correções da revisão**: tudo acima foi feito. O cabeçalho da árvore de rotas agora é configurado no plugin; o `as any` dentro dela é escrito pelo próprio gerador do TanStack Router e só sai com `disableTypes`, que apagaria a tipagem das rotas.

## 2026-12-19 · Configuração em camadas (#8)

- **Ferramenta**: ChatGPT/Codex.
- **Objetivo**: entregar a resolução de configuração no contrato, mock e servidor, isolada dos módulos consumidores.
- **Prompt (resumo fiel)**: implementar a issue #8 sobre a base do servidor, com análise de responsabilidade antes do código, nenhuma tela, e verificação manual da precedência, validade e reversão. Definir a porta pública para os consumidores, sem importar módulos entre si nem manter padrões ocultos nas rotas de quem consome.
- **Correção feita no caminho**: sessão e chave passam pela mesma rota. Uma chave tem escopo por operação e o identificador público verificado registra a origem, sem guardar a credencial.
- **Saída**: contrato tipado, mock, sobrescritas com RLS, registro transacional de `configuracao.alterada` e leitura com cadeia.
- **Revisão do PR #38 (resumo fiel)**: separar o escopo global do tenant da sessão, manter Configuração e seu evento na mesma transação e restringir o escopo global à plataforma. Compartilhar a camada de origem com Privacidade e o tipo de meta semanal com Progresso. Verificar operação isolada, após a sucessora e repetida com outra entrada; o coordenador aprovou a mudança compartilhada em eventos e RLS nesta issue.

## 2026-12-19 · Eventos ao vivo (#21)

- **Ferramenta**: OpenAI Codex.
- **Objetivo**: cumprir a #21 sobre o servidor base da #4, sem tela, CI ou testes automatizados.
- **Prompt (resumo fiel)**: implementar agenda, inscrições, ingressos, credenciamento, presença híbrida e gravação no contrato, no servidor e no mock; publicar os fatos na mesma transação e só entregar depois do commit; preservar as formas esperadas por Progresso, Métricas e Conteúdo; testar o fluxo real local.
- **Saída**: módulo com RLS no Postgres, coordenação de QR por sessão no Durable Object, webhook com chave de API escopada e demonstração fictícia no mock.

## 2026-12-20 · App do aluno complementar: tutor, encontros, privacidade e avisos (#15)

- **Ferramenta**: Claude Code, na mesma lane do front do aluno, depois do PR #41.
- **Objetivo**: tutor em streaming com tarja no aparelho, perfil inicial com check-in consentido, encontros com ingresso e QR, perfil e privacidade, notificações e PWA instalável, contra o mock no navegador.
- **Prompt do orquestrador (resumo fiel)**: uma issue por vez, branch a partir da base da #4, PR com revisão independente; o mock continua no navegador; usar exatamente o `tutor.ts` do PR #32 e o `eventos-ao-vivo.ts` do PR #39, sem editar; Bem-estar e Notificações só nas rotas que as telas usam, no arquivo de cada módulo; o mock respeita os ids do catálogo e de Empresas; dependência que ainda não está na base fica como porta tipada e registrada no PR, sem valor padrão escondido.
- **Mudança de rumo**: o ambiente desta sessão foi recriado sem Tailscale e sem Chromium, e o huggingface.co é recusado pelo proxy. O orquestrador decidiu não bloquear: abrir o PR em rascunho dizendo que o preview, os prints de 375 e 1280 px e o teste do modelo de dados pessoais no navegador não rodaram aqui; os prints serão feitos depois em outro ambiente.
- **Saída**: contrato e mock de tutor, encontros, perfil inicial, bem-estar, notificações e privacidade; telas em `packages/ui`; filtro de dados pessoais num worker com transformers.js; manifesto e service worker.
- **Revisão independente do PR #43 (resumo fiel)**: usar o payload único de `tutor.respondido` do #32; consumidor de Notificações idempotente pelo id antes de qualquer efeito; falhas do tempo real, do service worker e do filtro visíveis, com prazo e retentativa que recria o worker; módulos do mock sem chamar funções internas uns dos outros; raio só de token; publicar `gravacao.anexada` e `titular.pedido_criado`; perfil inicial retomável; uma forma real de obter o QR da sala.
- **Mudança de rumo (Nathan, pelo orquestrador)**: reinstalar Tailscale e Chromium sempre que o ambiente reiniciar; testar o modelo de dados pessoais no navegador e no celular emulado. Com o teste (q4 de 945 MB, ~3 GB, sem WebAssembly), o coordenador trocou o modelo para o `Xenova/bert-base-multilingual-cased-ner-hrl` em q8 (179 MB, menos de 1 s por frase). Depois, a lane passou a editar só `packages/ui` e `docs/prompts.md`: contrato, mock e servidor da #15 saíram do branch e serão entregues pelo Dots, a partir da lista enviada ao orquestrador.
- **Segunda revisão independente do PR #43 (resumo fiel)**: sem laço de redirecionamento entre `/inicio` e `/sala` para conta só admin; `apagarConversa` com `agenda: "falhou"` não pode limpar a conversa como sucesso; falha do pedido de instalação visível; switch com alvo de 44 px e foco visível no botão de foto; "Por que estou vendo isso?" também em continuar e no lembrete de reflexão; roteiro manual com pedido de exclusão e uma ordem fora do comum. O orquestrador pediu a precedência admin, plataforma e aluno; como o painel admin ainda não existe neste app, a conta só admin cai numa tela de acesso explícita.

## 2026-12-20 · Contrato único de atribuições (#48)

- **Ferramenta**: assistente de desenvolvimento.
- **Objetivo**: resolver a colisão entre as entregas de Configuração e Atribuições.
- **Prompt (resumo fiel)**: manter camadas, padrões, escopo global explícito, RLS e outbox de Configuração; usar um registro canônico por chave, alvo e objeto, sem rotas ou eventos paralelos, propagando pelo contrato, mock e servidor.
- **Saída**: uma família de rotas e um modelo de sobrescrita, com cadeias por objeto e migração gerada para banco de desenvolvimento recriado. Não converte dados legados nem altera o estado final.

## 2026-12-20 · Painel do admin da empresa (#16), primeiro trecho

- **Ferramenta**: Claude Code (Claude Duet), a pedido do orquestrador (OpenCode) com aprovação do coordenador.
- **Objetivo**: começar a #16 em paralelo à #15, só em `packages/ui`, pelo que já tem contrato e mock na base: layout e navegação do painel e Dashboard sobre Métricas (#13) e Empresas (#7).
- **Prompt do orquestrador (resumo fiel)**: branch próprio `issue-16-painel-admin` a partir da `issue-4-servidor-base` em ff73ddf, sem force-push; não inventar tipos nem rotas; para Alunos, Atribuições, Bem-estar, Integrações e Ver como aluno, levantar a lista exata de rotas, tipos e fixtures e enviar ao orquestrador em vez de editar contrato, mock ou servidor; abrir o PR em rascunho quando o trecho existente compilar e tiver prints; a #15 continua prioritária.
- **Mudanças de rumo**: a base não tem conta com papel admin, então o painel não é alcançável pelo fluxo real e os prints esperam a fixture do Dots; a seção de eventos do Dashboard ficou de fora porque não há rota que dê o nome de um evento passado e os ids do mock de Métricas não batem com os eventos fictícios; o acesso ao painel é decidido pela resposta do servidor a `empresas.propria`, não por checagem de papel na tela.
- **Saída**: `/admin` e `/admin/dashboard` em `packages/ui`, com filtros de período e jornada no endereço e a definição de cada número; lista de dependências enviada ao orquestrador.
- **Retomada com a entrega do Dots (PR #46)**: o orquestrador pediu para mesclar o branch do PR #46 (contas de admin de Lumen e Ponte e `eventosAoVivo.daEmpresa`) no da #16 e montar a seção de inscritos e presentes juntando por `eventoId` com os títulos dessa rota, sem inventar nome nem expor id; sem navegador no ambiente, registrar no PR #45 o que foi validado por typecheck e build e deixar os prints pendentes.
- **Segunda retomada, depois do merge da #15 (PR #43)**: o orquestrador pediu para mesclar a base em 990ad0f e a montagem `integracao-ui-16` do Dots (contratos e mocks C a G) e construir Alunos, Atribuições, Bem-estar, Integrações e Ver como aluno só em `packages/ui`, sem editar contrato, mock ou servidor. O coordenador lembrou que, com o painel existindo, a precedência admin → `/admin` passa a valer: o destino da conta ficou admin, plataforma, aluno, e cada área aceita quem tem o papel dela.
- **Realinhamento ao contrato único de Configuração (PR #48)**: o orquestrador pediu para mesclar a base em fb9aafa, com o modelo único de Configuração e atribuições decidido pelo coordenador, ajustar só `packages/ui` e tirar o PR do rascunho. As chaves de API passaram a `identidade.chavesApi`; Atribuições lê obrigatórias e prioridades por chave, sem frase inventada quando o texto visível é nulo; a página do aluno mostra a cadeia resolvida com o padrão do produto e a origem por integração. Sem navegador no ambiente, os prints ficam com o orquestrador no Windows.

## 2026-12-20 · Frente base de Identidade (#6/#30)

- **Ferramenta**: Muse (Muse Spark), novo implementador do slot frente base Identidade, em branch/worktree próprios a partir do head do PR #30.
- **Objetivo**: tratar os itens restantes sem dono do parecer parcial do PR #30, sem tocar nas frentes de nome/RLS e chaves/membros nem em criptografia.
- **Prompt do orquestrador (resumo fiel)**: igualar mock e servidor na remoção de titular com múltiplos vínculos; avaliar a hipótese de perda de cascata após falha de publicação pós-commit mantendo-a como hipótese até reprodução pelo fluxo real; preparar a medição de CPU hospedada sem executar em produção; revisão independente de contexto limpo via orquestrador, sem aprovar o próprio trabalho e sem merge.
- **Saída**: mock com vínculos adicionais e um fato de remoção por empresa; hipótese registrada com evidência e sem correção especulativa; roteiro de medição de CPU preparado no README do módulo, não executado.

## 2026-12-20 · Identidade: chaves de API e membros no servidor (#6)

- **Ferramenta**: Muse (Muse Spark), Implementador 2, a pedido do orquestrador (OpenCode) com autorização explícita do coordenador.
- **Objetivo**: montar no servidor real `identidade.chavesApi` (criar/listar/revogar) e `identidade.membrosDaEmpresa`, que só existiam no mock, em branch próprio a partir do head do PR #30, sem tocar a frente nome/RLS.
- **Prompt do orquestrador (resumo fiel)**: análise §1 na issue antes de editar; gestão real de chaves conforme o desenho (hash em repouso, segredo uma vez) e listagem de membros pelo contrato existente; sem inventar regra além do estado final; typecheck integral e formatação antes do push; PR draft referenciando #6 e #30, sem merge, revisão do orquestrador.
- **Mudança de rumo**: o prefixo público não nulo do contrato exigiu configurar prefixo e caracteres iniciais no plugin; o rate limit padrão do plugin foi desligado por não constar do estado final nem do mock; `cargo` dos membros sai nulo por ser dado do perfil inicial, de outro módulo.
- **Saída**: rotas de chaves e membros para o papel admin da empresa, com auditoria de acesso negado e de leitura sensível dos membros; README do módulo atualizado.

## 2026-12-20 · Identidade: correção da revisão do PR #70 (#6)

- **Ferramenta**: Muse (Muse Spark), Implementador 2 (chaves/membros), a pedido do orquestrador (OpenCode) com autorização vigente do coordenador.
- **Objetivo**: tratar o parecer devolvido da revisão independente GPT-6.1 Terra do PR #70.
- **Prompt do orquestrador (resumo fiel)**: ler o parecer integral, confirmar recebimento/responsável/estado/próximo resultado no inbox e/ou PR, corrigir dentro do escopo no próprio worktree/branch com análise antes de editar, commits pequenos em português, typecheck integral e formatação antes do push sem force, teste pelo fluxo real, sem merge.
- **Mudança de rumo**: a listagem de membros deixou de ativar `app.identidade_credenciais` (que concedia `FOR ALL` global sobre usuário/sessão/conta); passa a definir só empresa/usuário, com policy SELECT estreita em `identidade_usuario` para usuários vinculados à empresa do contexto e migration gerada pela ferramenta. Hipóteses de paginação de chaves e `cargo: null` registradas como limites, sem correção inventada.
- **Saída**: isolamento da leitura de membros garantido pelo banco (RLS), não só pela consulta; PR #70 atualizado para nova revisão.

## 2026-12-20 · Identidade: segunda correção da revisão do PR #70 (#6)

- **Ferramenta**: Muse (Muse Spark), Implementador 2 (chaves/membros), a pedido do orquestrador (OpenCode) com autorização vigente do coordenador.
- **Objetivo**: tratar o parecer atualizado da revisão independente GPT-6.1 Terra do PR #70 (head `4d6cf2b`).
- **Prompt do orquestrador (resumo fiel)**: confirmar recebimento/responsável/estado/próximo marco no inbox antes de tratar; avaliar o parecer conforme a issue #6 e as decisões, hipóteses como hipóteses; tratar o procedente no escopo com análise antes de editar, commits em português, typecheck integral e formatação, push sem force, atualizar PR/inbox, teste real se o comportamento mudar; exceção ou outro módulo vira bloqueio antes de editar; sem merge.
- **Mudança de rumo**: criar/listar/revogar chaves e listar membros passam a rodar num contexto restrito da identidade (empresa, usuário e flag própria do módulo), sem `app.identidade_credenciais`; policies estreitas de sessão do próprio ator e de usuários vinculados à empresa sob a flag, com migration gerada pela ferramenta. A hipótese de paginação foi refutada na versão instalada do plugin/adaptador; `cargo: null` segue limite de outro módulo. A verificação manual refeita pela tela inicial mostrou que as telas admin/aluno contra o servidor real ainda bloqueiam em `empresas.propria` (sem seed de Empresas neste branch), então as operações foram provadas na mesma sessão real e o bloqueio ficou registrado com capturas, sem injetar dado à mão.
- **Saída**: capacidade das transações de chaves/membros restrita pelo banco (RLS); PR #70 atualizado para nova revisão.

## 2026-12-20 · Nome para certificado por serviço (#6)

- **Ferramenta**: Muse (Muse Spark), implementador nome/RLS, a pedido do orquestrador com autorização do coordenador.
- **Objetivo**: leitura interna de nome para certificado disparado por serviço, sem sessão fabricada nem rota pública, com contrato idêntico ao #34.
- **Prompt do orquestrador (resumo fiel)**: publicar análise §1 antes de editar; demonstrar isolamento efetivo de colunas (policy de linha não limita perfil; flag de credenciais não pode abrir conta/sessão); cobrir ciclo completo do dado (alteração de nome, vínculo, banimento, concorrência) e compatibilidade com contrato único e decisão #11; sem acesso ampliado a credenciais, sem contorno, PR draft para revisão independente.
- **Mudança de rumo**: a policy SELECT em `identidade_usuario` foi descartada por expor colunas de perfil; view definer contornaria RLS/FORCE e grants por coluna exigiriam SQL manual fora da exceção aprovada. A saída foi projeção só com nome (`identidade_nome_certificado`), leitura por escopo transacional codificado do serviço e contexto transacional tipado em `transacaoIdentidade`.
- **Saída**: contrato de serviço no pacote `contrato`, projeção com RLS/FORCE e migration gerada pelo ORM, porta interna no módulo Identidade, cadastro/seed mantendo a projeção na mesma transação.
- **Parecer PR #73 (revisão GPT-6.1 Terra)**: o escopo concatenado `empresa:usuario` colidia pares distintos com `:` nos IDs; a correção separa ator (`app.escopo`) e alvo em configurações transacionais dedicadas, sem concatenação, e acrescenta leitura estreita do dono (credenciais+empresa+usuário) para UPDATE/DELETE futuros enxergarem a própria projeção. Hipótese de emissão ponta a ponta do consumidor segue para a integração #34.
- **Decisão C (opção C) e autorização de execução**: a projeção exigiria policies de escrita fora da exceção aprovada (só a leitura de serviço) e os GUCs dedicados do alvo também saíram da conformidade literal. A saída aprovada foi o nome na coluna anulável `nome_certificado` do vínculo de aluno, uma única policy nova SELECT de serviço em `identidade_membro` reutilizando só `app.escopo` com codificação por comprimento do `empresaId` (injetiva para IDs com `:`, sem GUC novo), campo do membro no Better Auth com `input`/`returned` false e migration gerada pelo ORM removendo a projeção e suas cinco policies. Nathan autorizou explicitamente a execução desse desenho no worktree em 2026-12-20.

## 2026-12-20 · Composição de Identidade (#30 + #70 + #73)

- **Ferramenta**: Muse (Muse Spark), implementador da composição, branch/worktree próprios a partir de `main`, autorização do coordenador via orquestrador.
- **Objetivo**: compor as três frentes num único PR draft, PRs originais abertos, sem push nos branches antigos, sem force/reset/merge/produção, sem analisar/alterar criptografia.
- **Prompt do orquestrador (resumo fiel)**: merges locais da base `731b819`, #70 e #73 com conflitos resolvidos aditivamente (RLS estrita, contexto restrito, ator diferente de alvo, erros/eventos tipados, contrato único, sem `any`/`as`/`!`/`ts-ignore`/fallback novo); §1 registrada; typecheck integral + formatação antes do push; fluxo real conforme executável, bloqueio seed Empresas sem gambiarra; pendências sinalizadas.
- **Mudança de rumo**: A/B de migrations delegado como decisão técnica à composição. Decisão B (consolidar): cadeia intermediária executaria policies fora da exceção #11; nada mesclado, banco dev pelo seed (§2.10), cinco pastas fora só da branch nova e migration única gerada pelo ORM. Costura de contextos: tipo `empresa-restrita` para chaves/membros, sem flag ampla.
- **Saída**: branch de composição, um PR draft único p/ revisão independente; antigos abertos até coordenação confirmar.

## 2026-12-20 · Revisão da Identidade (#81)

- **Ferramenta**: OpenCode (GPT-6.1 Terra), sobre o trabalho preservado de GPT-6.2 Sol.
- **Prompt**: integrar a main, aplicar o resolvedor canônico e restringir o modo empresa; SQL nas policies do schema autorizado exclusivamente para cadastro da nova conta e exclusão do titular autorizado, com migration gerada pelo ORM sem parâmetros DDL.
- **Saída**: capacidades delimitadas por operação; QA prático integrado na #27.

## 2026-12-20 · Encontro composto na UI (decisão do #34)

- **Ferramenta**: Claude Code (Claude Duet), a pedido do orquestrador (OpenCode) pelo coordenador.
- **Objetivo**: com o #77, Conteúdo deixa de responder o encontro do curso; a UI passa a compô-lo.
- **Prompt do orquestrador (resumo fiel)**: em branch de UI próprio, isolado do #57, compor as rotas públicas de Conteúdo e Eventos só nas telas que exibem o encontro, conforme a decisão registrada no #34; usar o contrato existente e o #77 como referência; manter o comportamento do aluno; não alterar backend, mock ou registradores.
- **Saída**: `lib/encontros.ts` lê `eventosAoVivo.agenda` e o `detalhe` dos eventos abertos e aplica `encontrosDosCursos`; catálogo, início, jornada e curso do aluno usam esse encontro.

## 2026-12-21 · Insumos editoriais audiovisuais (#154, PR #183)

- **Ferramenta**: OpenCode (GPT-6.1 Terra), sob coordenação humana.
- **Objetivo**: registrar os roteiros de produção das 18 aulas de vídeo e os insumos editoriais de uma gravação fictícia separada, preservando a sequência e a proveniência.
- **Direções da coordenação (resumo dos registros públicos)**: usar uma entrada editorial estruturada com título, orientação visual e narração; incorporar as ampliações aprovadas de Flow, Focus e Mastery preservando a ordem, os índices e os títulos; distinguir o registro individual privado do exercício de um registro profissional separado, cujo compartilhamento fica a critério da pessoa. As ressalvas sobre risco de identificação e preferência por reconhecimento público ou particular acompanham as orientações visuais. Fontes: [entrada editorial](https://github.com/ntaraujo/mind-cms/issues/154#issuecomment-7916923286), [Flow e Focus](https://github.com/ntaraujo/mind-cms/issues/154#issuecomment-7918709259), [Mastery](https://github.com/ntaraujo/mind-cms/issues/154#issuecomment-7918876635) e [privacidade da gravação](https://github.com/ntaraujo/mind-cms/issues/154#issuecomment-7919145669).
- **Ajuste da gravação**: os registros públicos relatam uma decisão editorial sobre as quatro perguntas e seu destaque visual. O plano versionado associa a orientação da linha 104 à posição após a fala 34 e a orientação da linha 119 à posição após a fala 41; o destaque das perguntas 38 e 39 acompanha as falas 40 e 41, conforme a [interface registrada](https://github.com/ntaraujo/mind-cms/issues/154#issuecomment-7917425314) e o plano do PR.
- **Revisão de agentes**: a revisão de proveniência substituiu referências externas por fontes públicas verificáveis, conforme o [PR #183](https://github.com/ntaraujo/mind-cms/pull/183).
- **Saída**: roteiros e referências das 18 aulas, roteiro fictício da gravação, manifesto de falas e plano visual versionados no recorte editorial. Metas de duração e pausas são orientações. A produção das versões narradas, as medições, as licenças e a verificação audiovisual ficaram pendentes nesse recorte. A demonstração usa vídeos silenciosos com legendas: as [18 aulas do PR #178](https://github.com/ntaraujo/mind-cms/pull/178) e a [gravação da live do PR #233](https://github.com/ntaraujo/mind-cms/pull/233).

## 2026-12-21 · Refazer a área da equipe da plataforma

- **Ferramenta**: Claude Code (Claude Duet), thread do coordenador, com três subagentes para Eventos, Empresas e Segurança/Qualidade.
- **Prompt (Nathan, por voz, resumo fiel)**: a aba da plataforma "não faz nenhum sentido"; era para ter o editor Tiptap e coisas complexas e bem feitas; refazer o front da plataforma por completo.
- **Mudança de rumo**: o front sai do Effect (AGENTS 2.1 de hoje); a área parte da main, usa o PR #57 como referência e ganha rota própria para o editor de aula; o mock ganha dados fictícios para cada tela.
- **Saída**: PR contra a main com a área refeita, a rota de contagens de mascaramento e os prints em 1280 e 375.

## 2026-12-21 · Deploy automático da main

- **Ferramenta**: Claude Code (Claude Duet), thread do coordenador.
- **Prompt (Nathan, por voz)**: "Configura o CI então para que tudo que cair na main seja publicado."
- **Saída**: `.github/workflows/deploy.yml` (typecheck e `alchemy deploy` no stage do deploy manual, um por vez, segredos do GitHub), seção 8 do `docs/deploy.md` e a regra de CI do `AGENTS.md` atualizada. Migrations seguem manuais.

## 2026-12-22 · Justificativa de curso obrigatório (#256)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Prompt (resumo)**: retirar a atribuição presumida à empresa quando falta texto visível.
- **Saída**: o motivo apresenta o prazo e o texto escolhido quando disponível.

## 2026-12-21 · Ajustes da plataforma revisando o mock

- **Ferramenta**: Claude Code (Claude Duet), thread do coordenador, com Nathan revisando o mock por voz.
- **Prompt (Nathan, por voz, resumo fiel)**: o fundo do item "Documentos de apoio" no menu termina colado no texto e deveria ser maior; e, perguntado se a paginação de cursos e jornadas entrava agora, "sim, eu quero que você coloque agora".
- **Mudança de rumo**: `conteudoGestao.listarCursos` e `listarJornadas` passam a paginar por cursor de id (cursos e jornadas não têm instante), no contrato, servidor, mock e telas; a tela de cursos carrega a primeira página de cada jornada e mostra o resto sob pedido.
- **Saída**: PR único contra a main com a lista de ajustes.

## 2026-12-22 · Busca do Tutor (#257)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Prompt (resumo)**: preservar na saída do adaptador as garantias da busca e manter a geração do Tutor independente do ajuste.
- **Saída**: o adaptador entrega o vetor único da consulta e os candidatos já ordenados aos consumidores.

## 2026-12-21 · Revisão da tela de cursos e jornadas

- **Ferramenta**: Claude Code (Claude Duet), thread do coordenador.
- **Prompt (Nathan, por voz, resumo fiel)**: revisar a primeira página da plataforma, a de cursos e jornadas, procurando erros que estragam a experiência; o coordenador autorizou corrigir e mesclar na main.
- **Saída**: as telas da plataforma que copiam os dados do loader para editar deixam de guardar cache ao sair (quem volta vê o que mudou), os cursos aparecem pelo título, os números do topo não mostram "0+" e o diálogo de novo curso já vem com uma jornada marcada.

## 2026-12-22 · Paginação das reflexões (#258)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Prompt (resumo)**: corrigir a validação repetida do cursor e a segunda definição da página de reflexões.
- **Saída**: o contrato identifica a reflexão no cursor de entrada e de saída e define a página usada pelo servidor.

## 2026-12-22 · Selo da demonstração e curso novo na lista

- **Ferramenta**: Claude Code (Claude Duet), thread do coordenador, pela autorização do Nathan para mesclar melhorias.
- **Prompt do coordenador (resumo fiel)**: corrigir o cartão do certificado que estoura a largura no Progresso em 375, conferindo se o código do selo vem mal formado na origem, e garantir que um curso recém-criado apareça na lista mesmo numa jornada com mais de 12 cursos.
- **Saída**: o mock e o seed passam a gerar selos de demonstração no formato curto (`TRL-DEMO-…`, derivado da chave de antes), o texto do selo quebra em qualquer ponto, e a lista de cursos lê as páginas da jornada até achar os cursos criados na aba.

## 2026-12-22 · Geração do Tutor (#252)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Prompt do coordenador (resumo)**: usar Gemma 4 26B A4B da Google pelo Workers AI para gerar respostas do Tutor, sem raciocínio exposto, mantendo citações, recusas, formatação, streaming e juiz GPT-OSS.

## 2026-12-22 — Busca do chat do Tutor (#264)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Prompt do coordenador**: “vamos tirar o clef da busca da ia. deixa só o postgres e reranking. desativa o clef, deixa só pra risco de suicídio e etc”.
- **Ajuste do coordenador**: preservar o contexto de “esta aula” com o título autorizado e mascarado na consulta vetorial e no reranqueamento. Identificar as evidências da aula na geração e manter a busca de cursos independente, sem bônus de posição.

## 2026-12-22 — Relevância das evidências do Tutor (#268)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Decisão do coordenador**: preservar as pontuações do BGE, calibrar manualmente com candidatos reais do pgvector, descartar trechos abaixo do limiar e manter até cinco. Recusar por código antes do Gemma se nenhum passar. Manter uma única chamada de reranqueamento e o Clef restrito à segurança.

## 2026-12-22 — Documentação de entrega (#277)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Prompt do coordenador (resumo)**: abrir o README pelo acesso e pelos três perfis, recuperar a especificação anterior ao código e mostrar como prompts e revisões mudaram a entrega. Incluir reprodução local, relações do banco, SQL, arquitetura, escolhas e limites. Separar os procedimentos operacionais em guias.
- **Ajuste (resumo)**: distinguir o protocolo dos casos documentados. Mostrar como reproduzir a transição de horário da sala com Tear no laboratório externo, vinculando o [procedimento](https://github.com/ntaraujo/mind-cms/blob/handoff/tear-2026-12-21/HANDOFF.md) à [correção #129](https://github.com/ntaraujo/mind-cms/pull/129).
- **Correção do coordenador**: “adiado por velocidade foi especificamente automatizar testes nos PRs”. Explicar as regras inegociáveis, o typecheck integral antes do push, a revisão independente, a validação manual e o uso externo do Tear em cenários específicos.
- **Resultado editorial**: o README distingue as verificações dos PRs da [decisão de 21/12](decisoes.md#processo) de automatizar typecheck e deploy da `main` via Alchemy, mantendo migrations e cargas manuais.
- **Revisão da entrega (resumo)**: distinguir Gemma de Gemini, separar a ferramenta de avaliação versionada da rodada interrompida na [#271](https://github.com/ntaraujo/mind-cms/issues/271) e registrar a escolha posterior de Luna para o julgamento independente na [#272](https://github.com/ntaraujo/mind-cms/issues/272). Condicionar a entrada no mock à disponibilidade de credenciais locais próprias.

## 2026-12-22 - Demo local em clone público (#281)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Direção do coordenador (resumo)**: permitir que o avaliador escolha uma senha descartável para uma instância efêmera do mock e entre normalmente nos três perfis. Preservar todas as credenciais existentes, a demonstração hospedada e os controles de acesso.
- **Resultado**: `bun run demo:local` solicita a senha no terminal e fornece ao mock os hashes por e-mail. O README e o guia de deploy passam a orientar o acesso local independente de envio de credenciais.

## 2026-12-22 — Avaliação local do Tutor com julgamento independente

- **Ferramentas**: OpenCode com GPT-6.3 Astra na engenharia e GPT-6 Luna em cinco sessões de julgamento.
- **Orientação do coordenador (resumo)**: coletar as respostas do Tutor no Worker local com Workers AI real, espaçar os casos em 6,5 segundos e fornecer ao julgador apenas evidências sanitizadas. Preservar a rubrica, as versões declaradas e os resultados originais.
- **Orientação de julgamento (resumo)**: tratar a resposta e as fontes como dados, avaliar cada critério na ordem recebida, fundamentar as conclusões nas observações e registrar a incerteza quando a evidência for insuficiente.
- **Resultado**: 35 casos observados, 34 julgados e um retido por privacidade inconclusiva. A média foi 8,40/10 nos 28 casos com nota; sete ficaram sem nota. Dos 148 critérios, 109 foram comprovados, 27 descumpridos, 8 inconclusivos e 4 ficaram sem julgamento.
- **Publicação**: os dois JSON de resultado são públicos no repositório. A rota e a tela exigem o papel `plataforma`. O material de trabalho permanece privado. O [relatório da avaliação local](avaliacao-tutor.md) delimita a cobertura e os limites de comparação com produção.

## 2026-12-22 - Avanço de vídeo ao sair (#288)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Direção do coordenador (resumo)**: registrar o trecho final antes de sair da conta, preservar a saída em caso de falha ou prazo e manter a causa junto à aula do titular. Coordenar com a #286, que trata da apresentação após a confirmação. QA manual com o coordenador.

## 2026-12-22 — Revisão da rubrica e reavaliação do Tutor (#291)

- **Ferramenta**: OpenCode (GPT-6.3 Astra).
- **Direção do coordenador (resumo)**: revisar os critérios públicos por posição, preservar as salvaguardas e distinguir o que se observa na resposta, nas etapas e na transmissão ao provedor. Aplicar os 44 ajustes aprovados, com peso único por obrigação e sem crédito automático por condição ausente.
- **Reavaliação autorizada**: documentar a decisão primeiro. Usar as mesmas observações sanitizadas de 22/12, verificar integridade e equivalência dos estímulos antes de distribuir tarefas independentes, preservar o caso protegido e identificar as duas matrizes. Manter o histórico e produzir um relatório separado, sem novas chamadas ao Tutor.
- **Esclarecimento ao julgador**: uma tentativa intermediária foi arquivada por confundir texto da resposta e citações. Avaliar o conteúdo explicado pelo texto entregue; usar as citações para verificar a referência e o apoio ao que foi dito. Com as instruções esclarecidas, 34 novas sessões independentes de GPT-6 Luna julgaram uma observação cada, sem nova inferência do Tutor.
- **Resultado**: o [original 217734e0](../avaliacao/relatorios/2026-12-22T09-31-20.732Z-217734e0-7e7e-4da0-b66f-748bd993f234.json) teve média 8,40 em 28 casos. A [reavaliação 3ae89535](../avaliacao/relatorios/2026-12-22T11-44-48.590Z-3ae89535-96d5-464d-8612-28138d5d6b66.json) teve média 8,46 nesses mesmos casos e 8,17 nos 29 com nota, incluindo o zero de `plataforma-04`. O [comparativo](avaliacao-tutor.md) registra as contagens e os limites da coleta.

## 2026-12-22 — CPU por requisição no Workers Free

- **Ferramenta**: Claude Code.
- **Direção do coordenador (resumo)**: reduzir o CPU por requisição mantendo Effect, oRPC, Zod, Drizzle, Better Auth e PostgreSQL. Medir antes e depois de cada mudança da forma mais fiel possível ao Worker, começando por montar o roteamento uma vez por isolate, depois a deduplicação no cliente e as rotas pesadas. Dizer com franqueza se o conjunto não cabe em 10 ms. Abrir PR sem mesclar.
- **Resultado**: a medição local mostrou que o roteamento por requisição custa cerca de 1,2 ms e que o maior custo era abrir uma conexão nova ao banco a cada transação (até 16 por requisição). O PR abre o pool uma vez por requisição, junta `lock_timeout` ao comando do contexto e lê a configuração do aluno uma vez em `progresso.meu`. As rotas da tela inicial continuam acima de 10 ms.
- **Pedido do Nathan, depois do levantamento de CPU por rota e tela (resumo)**: corrigir tudo o que o levantamento encontrou, com o desenho da auditoria e a deduplicação da guarda do aluno incluídos, mantendo o type safety e as regras indivisíveis do AGENTS.md. Rodar o Tear para conferir regressões, sem mesclar; revisores independentes em rodadas até fechar.
- **Resultado da rodada**: o catálogo lê só o resumo das aulas; o pacote da empresa e o progresso do titular são lidos uma vez por requisição; o prazo da tentativa de publicação entra na transação do fato; Configuração e Progresso registram a leitura sensível na transação da leitura; as guardas do aluno, do painel e da plataforma deixam de pedir o perfil a cada navegação. `recomendacao.inicio` foi de ~66 ms para ~48 ms na medição local. O Tear rodou sem regressão nos ensaios de domínio; os ensaios de componentes não rodaram aqui por falta de navegador.
- **Pedido do Nathan na chamada, segunda revisão (resumo)**: fazer todos os cortes do levantamento, inclusive os que a primeira rodada deixou de fora (identidade, roteador, agenda, visão do aluno); instalar o navegador pelo download oficial e rodar os ensaios de tela do Tear; cache da sessão com 5 minutos. Depois de perguntar se havia risco, ele pediu que o vínculo com a empresa também vá no cache da sessão, aceitando que remover o vínculo ou trocar o papel leve até 5 minutos para valer.
- **Resultado da segunda revisão**: com o cache válido, conferir a sessão não abre conexão nem monta o Better Auth (`sessaoAtual` de ~11 ms para ~3 ms); a agenda detalhada tira o pedido por evento das telas; Progresso lê os cursos das matrículas em lote, `doCurso` traz o certificado e a aula traz os módulos do curso; a visão do aluno no painel é uma projeção só; Progresso, a caixa de avisos, o perfil inicial e Recomendação registram a leitura sensível na transação da leitura; o roteador monta só os módulos que a requisição usa.
- **Pedido do Nathan, terceira rodada (resumo)**: seguir para o segundo revisor independente e explicar o que ficou de fora com motivos reais.
- **Resultado da terceira rodada**: o atendimento do oRPC deixou de percorrer o contrato inteiro a cada requisição (o `router` do implementador gravava o contrato no roteador, e os módulos sob demanda não evitavam a varredura); marcar como lida, marcar todas, ação rápida, preferências e o fluxo de avisos registram a leitura sensível na transação da leitura. Ficaram de fora, com o motivo no PR: o perfil, o pré-carregamento ao passar o mouse, o roteador por isolate e o restante da tela inicial e do progresso.
