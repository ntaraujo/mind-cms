# Fases e trabalho em paralelo

As fases são consequência do estado final. Cada uma é um alvo para um conjunto de agentes, e o que pode rodar em paralelo está separado por lane (frente de trabalho). O andamento fica nas issues do GitHub; este documento diz a ordem e as dependências.

## Regras de paralelismo

- **Cada issue tem um módulo.** Issues de módulos diferentes podem andar ao mesmo tempo porque cada uma é dona das suas tabelas, rotas e testes manuais.
- **Mudança de contrato é aditiva e no arquivo do módulo.** Cada módulo cria seu próprio arquivo em `packages/contrato/src/` e exporta nele suas rotas, tipos e payloads de evento. Evita conflito no `index.ts` e no `eventos.ts`; conflito que sobrar resolve no branch do PR mais novo, preservando o que o outro já tinha.
- **Uma lane de UI por vez.** O app do aluno e o painel admin vivem no mesmo `packages/ui` e no mesmo contrato; telas de uma mesma lane entram em sequência. O back de cada módulo anda em paralelo com a UI que consome o contrato pelo mock.
- **Servidor base primeiro.** Os módulos do back dependem da issue #4 (Worker, Alchemy, contexto de empresa por tipo, RLS, transação com contexto, eventos pós-commit, hash em Durable Object). Até ela entrar, o trabalho de back fica no contrato/mock e o conteúdo autoral pode adiantar.
- **Seed completo por último.** O seed de demonstração que grava no banco depende dos schemas dos módulos que ele popula. O conteúdo autoral (issue #5) é independente e pode começar antes.
- **Revisão independente em todo PR**, com revisor de contexto limpo, antes do merge. O merge é do coordenador ou de um subagente integrador de contexto limpo.
- **Recursos compartilhados:** um só cluster Postgres local (porta 55432) e o cache global do Bun com hardlinks para o `node_modules`. Detalhes em [`paralelismo.md`](paralelismo.md).

## Fase 0 — Espinha (concluída)

- #1 / PR #3: monorepo Bun, typecheck integral, pacote de contrato com a espinha (ids, contexto, rota, catálogo de eventos), mock mínimo e pastas dos módulos.
- `main` em `fc52e5d`: documentação e Alchemy registrados.

## Fase 1 — Fundação em paralelo (agora)

| Lane | Issue | Situação | Observação |
|---|---|---|---|
| Front aluno | #2 | em andamento com o Duet | Telas do aluno contra o mock; consolida as rotas de catálogo, aula, início e progresso no contrato |
| Servidor base | #4 | em andamento com o OpenCode | Worker, Alchemy local e deploy, RLS, eventos pós-commit, hash em Durable Object |
| Conteúdo autoral | #5 | pronta | Textos originais das 9 cursos e os 4 documentos de apoio; não depende de código |
| Orquestração | este documento + issues #6 a #14 | aberto | Próximas frentes já descritas para outros agentes pegarem quando a dependência destravar |

## Fase 2 — Base de domínio e caminho crítico do case (após #4)

Podem rodar em paralelo entre si quando #4 estiver na `main`. Cada uma cria seu arquivo de contrato e suas migrações; conflitos de schema são resolvidos no branch do PR mais novo.

| Lane | Issue | Depende de | Por que é caminho crítico |
|---|---|---|---|
| Identidade | #6 | #4 | Login com papéis aluno/admin/plataforma e autorização no servidor: exigência obrigatória do case |
| Empresas | #7 | #4 | Empresas clientes, pacotes e RLS: base de todo dados isolado |
| Configuração | #8 | #4 | Camadas de padrão e sobrescrita usadas por Recomendação, Notificações e Bem-estar |
| Privacidade | #9 | #4 | Filtro de dados pessoais, consentimento, auditoria e direitos do titular: argumento LGPD da Mind e base do Tutor e Progresso |
| Conteúdo | #10 | #4 | Jornadas, cursos, aulas em blocos, rascunho/publicado e eventos de publicação: exigência obrigatória do case |
| Progresso | #11 | #4, contrato de catálogo/aulas (#2/#10) | Matrícula, progresso real por aula, conclusão, certificados, metas e reflexões: exigência obrigatória do case |
| Mídia | #12 | #4 | Upload direto ao R2 e leitura de vídeo por faixa: suporta aulas em vídeo |
| Métricas | #13 | #4 | Matrículas, taxa de conclusão e aulas com mais abandono em SQL: exigência obrigatória do case |
| Tutor | #14 | #4, fronteira de Privacidade (#9) | RAG com pgvector, citação de fonte, recusa, máscara e streaming: exigência obrigatória do case |

## Fase 3 — Extras e painéis (em paralelo com a Fase 2 quando houver agente livre)

Os módulos extras são independentes e escutam os eventos do catálogo; podem ser abertos assim que #4 estiver na `main`.

| Lane | Módulo / issue | Depende de | Entrega |
|---|---|---|---|
| Eventos ao vivo | #21 (`modulo:eventos-ao-vivo`) | #4, Progresso (#11) para presença | Lives e presencial, inscrição, ingresso com QR, credenciamento, gravação |
| Recomendação | #22 (`modulo:recomendacao`) | #4, Configuração (#8), eventos de Progresso (#11) | Obrigatórios com prazo, prioridades, recomendação por regras como dado e "por que estou vendo isso?" |
| Bem-estar | #23 (`modulo:bem-estar`) | #4, Privacidade (#9), Progresso (#11) | Check-ins antes/depois, agregados com 5+ respondentes, sinais para Recomendação |
| Notificações | #24 (`modulo:notificacoes`) | #4, Recomendação, PWA do front | Push no celular, lembretes, ações rápidas |
| Integrações | #25 (`modulo:integracoes`) | #4, Identidade (#6), Métricas/eventos | Webhooks assinados com fila e nova tentativa, API pública por chave com escopo, sinais de entrada |
| Front aluno complementar | #15 (`ui`) | #2 | Tutor em streaming com mensagens de etapa e tarja, evento/ingresso, perfil e privacidade (direitos LGPD), notificações |
| Front admin | #16 (`ui`) | #2 (mesma lane sequencial) | Dashboard com métricas SQL, alunos, atribuições, bem-estar agregado, integrações, ver como aluno |
| Front plataforma | #17 (`ui`) | #2 (mesma lane sequencial) | Cursos e jornadas, editor de curso e aula em blocos (Tiptap/BlockNote), documentos de apoio, eventos, credenciamento, empresas, qualidade do tutor, segurança e LGPD |

## Fase 4 — Fechamento (depois dos módulos e do front)

| Lane | Entrega |
|---|---|
| Casos da avaliação (#19) | Casos versionados em `avaliacao/casos/` por categoria; pode começar já, sem código |
| Avaliação do tutor (#20) | Comando local `bun run avaliar-tutor`, relatório versionado e tela de leitura do último relatório; depende de #14 e #19 |
| Seed completo (#26) | História de demonstração de `docs/conteudo.md` gravando direto no banco, embeddings uma vez, duas empresas, ~30 alunos, evento passado/futuro, check-ins, contas demo |
| Fechamento (#27) | Deploy final no plano gratuito, README com stack/arquitetura/banco/definições SQL/prompts, credenciais demo só por e-mail e QA manual com prints |

## Ordem de merge

1. #4 (base do servidor) destrava os módulos do back.
2. Contrato consolidado pelo front (#2) destrava Progresso e as telas seguintes.
3. Módulos de Fase 2 entram em qualquer ordem depois de #4; PRs que tocam schema ou contrato rebaseiam no branch do PR mais novo.
4. Fase 4 só começa quando os módulos que o seed popula estiverem na `main`.

## Para quem assumir a orquestração

- Estado do andamento: issues e PRs do GitHub, com os rótulos `pronta`, `em-andamento`, `em-revisao` e `bloqueada`.
- O que construir: `docs/`. Como trabalhar: `AGENTS.md` e `docs/orquestracao.md`. Revisão: `docs/revisao.md`.
- Credenciais de desenvolvimento ficam apenas no ambiente local do coordenador, fora do repositório; nenhum valor secreto entra em issue, PR ou commit.
