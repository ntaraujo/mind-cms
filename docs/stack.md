# Stack

Cada escolha tem um motivo. Trocar qualquer item desta lista exige decisão do coordenador registrada em [`decisoes.md`](decisoes.md).

Restrição do case: **custo zero**, tudo em planos gratuitos. Nada aqui pode exigir cartão cobrado.

## Front

| Item                            | Uso                                       | Por quê                                                                 |
| ------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| TanStack Start + React          | App do aluno e painel admin, um só app    | Rotas tipadas, SSR, roda em Cloudflare Workers                          |
| shadcn + Radix + Tailwind       | Componentes e estilo                      | Acessível por padrão, código no repositório, fácil de ajustar           |
| Tiptap ou BlockNote             | Editor de aula em blocos                  | Edição tipo Notion pronta em React; decidir na primeira issue do editor |
| PWA (manifest + service worker) | Instalação no celular, push, aula offline | Push de verdade inclusive no iPhone, sem loja de apps                   |
| transformers.js                 | Filtro de dados pessoais no navegador     | O texto sensível é mascarado antes de sair do aparelho                  |

## Contrato entre front e back

| Item       | Uso                                                                  | Por quê                                                                                                   |
| ---------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| oRPC + Zod | Um pacote de contrato com todas as rotas, entradas, saídas e eventos | A UI é tipada contra o contrato, não contra o servidor; mock e servidor real implementam o mesmo contrato |

## Back

| Item                           | Uso                                                                    | Por quê                                                            |
| ------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Effect                         | Serviços, erros tipados, injeção do contexto de empresa e usuário      | Sem contexto, a consulta não compila                               |
| XState (com integração Effect) | Fluxos com estado: matrícula, publicação, presença, entrega de webhook | Estados fechados, sem estado fugindo                               |
| Better Auth                    | Login, sessão, organizações (empresas), papel global, chaves de API    | Plugins prontos de organização, admin e API key; adaptador Drizzle |
| Bun                            | Runtime local, gerenciador de pacotes, typecheck                       | Rápido; mesmo fluxo em todos os pacotes                            |

## Dados

| Item                              | Uso                            | Por quê                                                     |
| --------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| Postgres no Neon (plano gratuito) | Banco principal                | RLS para isolar empresas, pgvector para o tutor, transações |
| Drizzle                           | Schema, consultas e migrations | Tipado; migrations geradas pela ferramenta                  |
| RLS do Postgres                   | Isolamento por empresa         | A regra vale mesmo se o código errar                        |
| pgvector                          | Busca semântica nas aulas      | Mesmo banco, mesma transação, mesma regra de empresa        |
| Hyperdrive                        | Conexão do Worker ao Postgres  | Mantém conexões e reduz latência                            |

## Cloudflare

Toda a infraestrutura Cloudflare é declarada em TypeScript com **Alchemy**: um arquivo único com os recursos e bindings tipados, usados pelo código. Desenvolvimento local pelo modo local do Alchemy (Miniflare), com Hyperdrive apontando para um Postgres local; Workers AI não roda localmente.

| Item                     | Uso                                                                                                  | Por quê                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Workers                  | Todo o app e a API                                                                                   | Roda perto do usuário, em paralelo, plano gratuito                                          |
| Durable Objects (SQLite) | Só onde precisa de um ponto único: tempo real por WebSocket, sessão do QR de presença, hash de senha | Coordenação exata e mais tempo de CPU que o Worker comum                                    |
| Queues                   | Eventos entre módulos e entregas de webhook                                                          | Nova tentativa e fila de mensagens mortas prontas                                           |
| Rate limiting binding    | Limite de uso do tutor por aluno                                                                     | Nativo, dispensa contador próprio                                                           |
| R2                       | Vídeos, imagens, anexos                                                                              | Compatível com S3, sem custo de saída, aceita leitura por faixa (Range) para pular no vídeo |
| Workers AI               | Modelo do tutor, embeddings, reranker e modelo de segurança                                          | Cota diária gratuita, dentro da mesma infraestrutura                                        |

## Fora da Cloudflare

| Item                            | Uso                                                                                                                                                  | Por quê                                                                |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Modal (crédito gratuito mensal) | Gerar narração dos vídeos de demonstração com modelo de voz aberto                                                                                   | Só na produção do conteúdo do seed, nunca no caminho do aluno          |
| CI só de deploy                 | Push na `main` roda typecheck e `alchemy deploy` (GitHub Actions); typecheck integral local antes de cada push; avaliação do tutor por comando local | Decidido pelo coordenador em 2026-12-21; ver `docs/deploy.md`, seção 8 |

## Limites gratuitos que afetam o desenho

Valores conhecidos no planejamento; confirmar na primeira issue de infraestrutura e registrar em [`decisoes.md`](decisoes.md).

- **Workers**: pouco tempo de CPU por requisição. O hash de senha não cabe; vai para um Durable Object. Fetch de saída por requisição é limitado: um evento nunca dispara vários webhooks numa mesma requisição, cada entrega é uma mensagem na fila.
- **Queues**: cerca de 10 mil operações por dia, e cada mensagem custa cerca de três. O seed grava direto no banco, nunca pela fila.
- **Workers AI**: cota diária em "neurônios", compartilhada por todos os modelos; acima dela a chamada falha. Embeddings do seed são gerados uma vez.
- **R2**: não usar o domínio `r2.dev` (tem limite de taxa); usar domínio próprio no bucket.
