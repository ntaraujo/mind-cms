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

## 2026-12-19 · App do aluno contra o mock (#2)

- **Ferramenta**: Claude Code (Claude Opus 5.5), numa sessão por voz e texto com o coordenador, com três subagentes em paralelo para o conteúdo fictício.
- **Objetivo**: construir o front de verdade do aluno, que vai ser iterado até a entrega, e não um mockup: login, Início, Catálogo, Jornada, Curso, Aula e Meu progresso, contra o mock.
- **Prompt do coordenador (resumo fiel)**: baixar o repositório inteiro e ler issues, docs e pacotes antes de escrever código; seguir as decisões já registradas; começar já, sem esperar a #1, e alinhar depois; o front tem que ser o que vai ser usado, então a qualidade importa.
- **Prompt dos subagentes de conteúdo (resumo fiel)**: escrever, para uma jornada, três cursos com quatro módulos de duas aulas cada, no ciclo aprender, aplicar, refletir; uma aula de vídeo com roteiro por curso; referências escolhidas só de uma lista fechada de literatura pública, copiadas exatamente; sem citação literal, número ou estudo inventado; tom calmo, sem travessão; verificar com `bun check` e reler procurando repetição.
- **Correções feitas no caminho**: a #1 entrou na main durante o trabalho e o branch passou a partir dela; o bloco de citação saiu do contrato porque convidava a inventar frases de autores; os arquivos da Satoshi não entraram no repositório porque a licença da Fontshare proíbe redistribuir a fonte por repositório, e o app carrega a fonte pela própria Fontshare; o rótulo de seção usa coral-escuro, porque coral em texto pequeno sobre claro não passa no contraste.
- **Saída**: rotas de conteúdo, progresso, início e sessão no `contrato`; mock com 9 cursos e 72 aulas, vídeos com legenda gerados do roteiro; app em `packages/ui`.
