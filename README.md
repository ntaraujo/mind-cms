# Plataforma de trilhas · case AI Engineer

Plataforma de cursos com trilhas para liderança e bem-estar no trabalho, construída do zero com IA como case técnico para o Mind Institute.

Este repositório começa pela documentação: o **estado final** é descrito primeiro, e as fases de implementação são consequência dele. O código é escrito por um conjunto de agentes de IA coordenados por issues, com revisão independente obrigatória em toda mudança.

## Como rodar

```sh
bun install
bun run typecheck
bun run --cwd packages/ui dev   # app do aluno em http://localhost:3000, contra o mock
```

No modo mock (`VITE_CONTRATO=mock` em `packages/ui/.env.development`), o contrato é atendido dentro da aba, com o conteúdo de `packages/seed/conteudo`: recarregar a página volta ao estado inicial. As contas de acesso não ficam no repositório.

Os vídeos das aulas em vídeo não ficam no repositório. Para gerá-los (precisa de `ffmpeg` e de um arquivo de fonte, que também não é versionado):

```sh
bun packages/mock/scripts/gerar-videos.ts <fonte.ttf ou .otf> packages/ui/public/midia
```

## Por onde começar

| Você é                             | Leia, nesta ordem                                                                                                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Avaliador                          | Este README → [`docs/contexto-mind.md`](docs/contexto-mind.md) → [`docs/estado-final.md`](docs/estado-final.md) → [`docs/arquitetura.md`](docs/arquitetura.md) → [`docs/prompts.md`](docs/prompts.md) |
| Agente de IA (qualquer plataforma) | [`AGENTS.md`](AGENTS.md) inteiro → a issue que recebeu → as seções do estado final que ela cita                                                                                                       |
| Coordenador                        | [`docs/orquestracao.md`](docs/orquestracao.md) → [`docs/fases.md`](docs/fases.md) → [`docs/revisao.md`](docs/revisao.md)                                                                              |

## Mapa da documentação

| Documento                                                                                                      | Conteúdo                                                                     |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`docs/contexto-mind.md`](docs/contexto-mind.md)                                                               | Quem é a Mind, como ensina, e o que isso muda no produto                     |
| [`docs/estado-final.md`](docs/estado-final.md)                                                                 | O alvo: pessoas, módulos, quem fala com quem, funcionalidades, seed          |
| [`docs/modulos/`](docs/modulos/)                                                                               | Um documento por módulo: responsabilidade, dados, eventos, contrato          |
| [`docs/telas.md`](docs/telas.md)                                                                               | Todas as telas e os módulos que as alimentam                                 |
| [`docs/design.md`](docs/design.md)                                                                             | Linguagem visual: tokens, contraste, princípios, skills de design            |
| [`docs/arquitetura.md`](docs/arquitetura.md)                                                                   | Princípios, contrato, eventos, isolamento, configuração em camadas           |
| [`docs/stack.md`](docs/stack.md)                                                                               | Cada tecnologia e o motivo; limites gratuitos                                |
| [`docs/conteudo.md`](docs/conteudo.md)                                                                         | Catálogo fictício, vídeos, documentos do tutor, história do seed             |
| [`docs/avaliacao-tutor.md`](docs/avaliacao-tutor.md)                                                           | Como a qualidade do tutor é provada                                          |
| [`docs/fases.md`](docs/fases.md)                                                                               | Fases, dependências e o que roda em paralelo                                 |
| [`docs/paralelismo.md`](docs/paralelismo.md)                                                                   | Worktrees, Postgres e node_modules compartilhados, revisão e merge delegados |
| [`docs/decisoes.md`](docs/decisoes.md)                                                                         | Escolhas e alternativas descartadas                                          |
| [`docs/proximos-passos.md`](docs/proximos-passos.md)                                                           | Fora do escopo agora                                                         |
| [`AGENTS.md`](AGENTS.md), [`docs/orquestracao.md`](docs/orquestracao.md), [`docs/revisao.md`](docs/revisao.md) | Regras e fluxo dos agentes                                                   |
| [`docs/prompts.md`](docs/prompts.md)                                                                           | Prompts usados no desenvolvimento                                            |

## O que o case pede e onde está

| Exigência do case                                                                                                    | Onde está no estado final                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Login com perfis aluno e administrador, permissão checada no servidor                                                | Módulo Identidade e acesso; Módulo Empresas e isolamento                                        |
| Catálogo em três jornadas (Flow, Focus, Mastery), aulas em texto ou vídeo, progresso por aula, admin cadastra cursos | Módulos Conteúdo e Progresso                                                                    |
| Dashboard do admin: matrículas, taxa de conclusão, aulas com mais abandono, calculados em SQL                        | Módulo Métricas                                                                                 |
| Tutor com IA que cita a aula de origem e diz quando não sabe                                                         | Módulo Tutor                                                                                    |
| Bônus: trilhas personalizadas por cargo, objetivos ou histórico                                                      | Módulo Recomendação                                                                             |
| Funciona no celular, dados fictícios, custo zero, segredos no servidor                                               | Arquitetura; Seed de demonstração                                                               |
| README com stack, banco, arquitetura e prompts                                                                       | Este README, [`docs/arquitetura.md`](docs/arquitetura.md), [`docs/prompts.md`](docs/prompts.md) |

Além do pedido: proteção de dados pessoais (LGPD) de ponta a ponta, isolamento por empresa cliente, eventos ao vivo e presenciais, notificações no celular, integração por API e webhooks e avaliação contínua do tutor.

## Stack em uma linha

TanStack Start + React + shadcn no front · contrato oRPC tipado · Effect e XState no back · Better Auth · Postgres (Neon) com Drizzle, RLS e pgvector via Hyperdrive · Cloudflare Workers, Durable Objects, Queues, R2 e Workers AI · Bun. Detalhes e motivos em [`docs/arquitetura.md`](docs/arquitetura.md).

## Estado

Documentação do estado final concluída; fases, dependências e trabalho em paralelo em [`docs/fases.md`](docs/fases.md). Andamento nas issues. Links da plataforma no ar e contas de demonstração são enviados por e-mail, nunca escritos aqui.

## Dados

Todo conteúdo, aluno, empresa e progresso deste repositório é fictício.

## Consultas do dashboard

O dashboard lê apenas [projeções do módulo Métricas](packages/servidor/modulos/metricas/schema.ts).
O [SQL das consultas](packages/servidor/modulos/metricas/dashboard.ts) usa a empresa autorizada e as duas pontas do período inclusivas:

- **Matrículas**: `count(*)` de matrículas criadas no período e na jornada selecionada.
- **Taxa de conclusão**: alunos distintos matriculados no recorte que concluíram pelo menos um curso no mesmo recorte, divididos pelos alunos distintos matriculados. Sem matriculados, a taxa é nula.
- **Abandono**: começa pelos alunos distintos que iniciaram cada aula no recorte. Dois `NOT EXISTS` verificam o histórico: um exclui quem concluiu a aula, o outro quem iniciou uma aula posterior do mesmo curso. A taxa é a proporção restante, ordenada da maior para a menor.
- **Eventos**: união de inscrições e presenças no recorte. Cada evento conta pessoas distintas em cada categoria, inclusive quando só uma categoria tem registros.

Para contas de empresa, grupos com menos de cinco pessoas não são exibidos:
matrículas e taxa ficam nulas quando a coorte matriculada não atinge o mínimo;
aulas e eventos abaixo do mínimo são omitidos. Para aula, a coorte é a de quem
iniciou; para evento, é a união entre inscritos e presentes. Plataforma mantém
os números exatos. Essa visibilidade é calculada no SQL e faz parte da chave
de cache, separada do filtro de jornada e período.

## Pré-voo de release

Consulte o [roteiro de QA manual da #27](docs/preflight-release.md) para
distinguir instalação limpa, upgrade e os aceites de login, PWA e Push.
