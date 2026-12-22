# Stack e decisões de engenharia

Referência do código: `3d492748` no histórico sanitizado. O [guia de deploy](deploy.md) descreve os três ambientes e os insumos de cada um. O [pré-voo](preflight-release.md) separa evidência observada de aceite pendente. Para o histórico das escolhas, consulte [decisões](decisoes.md).

## Ferramentas de desenvolvimento e qualidade

- **Bun 1.4.4 e TypeScript**: o `packageManager` e o lockfile fixam a instalação do workspace. `bun run typecheck` percorre os projetos relacionados, incluindo contrato, mock, UI e servidor. Uma mudança de contrato precisa compilar em todos os consumidores. `bun fmt --no-script` mantém a formatação consistente.
- **Git, issues e revisão independente**: uma branch por issue, análise de responsabilidade, entradas, saídas, eventos, consumidores e ordem antes da mudança. O coordenador decide escopo e publicação. Outro revisor confronta o diff com os requisitos e as evidências do fluxo manual.
- **Tear e Chromium em laboratório externo**: cenários gravados permitem repetir a mesma sequência de interações. O relógio controlado permite atravessar limites de horário sem esperar uma sessão real. Na [#125](https://github.com/ntaraujo/mind-cms/issues/125), abrir a sala antes do início deixava o QR ausente; após o fim, a sessão continuava visível. O [PR #129](https://github.com/ntaraujo/mind-cms/pull/129) registra a reprodução com avanço de dois segundos e a conferência dos dois limites após a correção, com cliente fictício. A tela usa os horários conhecidos e a expiração do QR, sem consultas periódicas. O [HANDOFF do Tear](https://github.com/ntaraujo/mind-cms/blob/handoff/tear-2026-12-21/HANDOFF.md) descreve a preparação do laboratório.

**Resultados do Tear.** Com serviços simulados, dois casos passaram intactos (convite e sala) e três passaram após adaptações no laboratório (painel, avisos e aula). Na #141, o cenário de erro de autenticação passou. No cenário de retenção, a asserção antiga exigia apagar o histórico. Ao receber o erro do contrato atual pelo cliente simulado, a interface preservou a conversa e exibiu um alerta. O [pré-voo](preflight-release.md#tear-externo--22122026) detalha essa incompatibilidade e o alcance do ensaio.

**Qualidade nos PRs.** A equipe adiou a automação de testes nos PRs para ganhar velocidade durante o desenvolvimento em paralelo. Manteve regras inegociáveis: typecheck integral antes do push, formatação, contrato único, erros explícitos, isolamento por empresa, revisão independente e validação manual com evidências. O Tear externo complementou a investigação de cenários específicos.

**Publicação da `main`.** Em **21/12/2026**, o coordenador autorizou o [workflow do GitHub Actions](deploy.md#ci): instalação com lockfile congelado, typecheck integral e deploy via Alchemy. Também há disparo manual. Revisão, Tear, avaliação do Tutor e aceite em aparelhos continuam separados do workflow.

## Do navegador ao banco

| Escolha                             | Responsabilidade e motivo                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React, TanStack Start/Router e Vite | UI de aluno, administração e plataforma, rotas tipadas e renderização no servidor. UI e `/rpc` compartilham a origem e a sessão no Worker.                                                                               |
| shadcn, Radix, Tailwind e Tiptap    | Componentes reutilizáveis, interação por teclado, estilos e edição de conteúdo rico em blocos.                                                                                                                           |
| Manifesto e service worker          | Base da PWA. Instalação, abertura independente, uso offline e Push exigem evidências próprias.                                                                                                                           |
| oRPC e Zod                          | `packages/contrato` define entradas, saídas e eventos. O mesmo cliente permite exercitar a UI com mock em memória ou serviços reais; persistência e permissões precisam de validação no servidor.                        |
| Effect e XState                     | Serviços com dependências explícitas e falhas tipadas; máquinas de estados delimitam as transições de fluxos.                                                                                                            |
| Better Auth e Drizzle               | Identidade, sessões, organizações e chaves de API; schema, consultas e migrations versionados.                                                                                                                           |
| PostgreSQL, Neon e pgvector         | Fatos e eventos de saída na mesma transação; RLS com contexto de empresa e titular. Vetores e índice HNSW junto do catálogo evitam manter um segundo banco de busca.                                                     |
| Hyperdrive e dispatcher             | Pool do Worker para `mind_app`. A conexão separada de `mind_dispatcher_vinculo` limita a emissão de prova à tentativa pendente do consumidor. Funções de vínculo e de agregação têm proprietários restritos e distintos. |

## Infraestrutura Cloudflare

[`alchemy.run.ts`](../alchemy.run.ts) declara a pilha em TypeScript com Alchemy e provedor Cloudflare `2.0.0-beta.88`. Os tipos dos bindings chegam ao Worker. O estado local fica em disco; a publicação compartilha o estado na conta Cloudflare entre operador e CI.

- **Workers**: `Website.Vite` integra o front e a entrada [`worker.ts`](../worker.ts) com `nodejs_compat`. CPU por invocação é um limite prático mesmo com banco rápido. O hash de senha é delegado a um Durable Object.
- **Durable Objects**: `HASH_SENHA`, `QR_SESSAO`, `NOTIFICACOES` e `AGENDA` isolam o trabalho de autenticação, o QR, o canal WebSocket por empresa e os prazos de coordenação.
- **Queues**: fila de eventos e fila de mensagens mortas, ambas com consumidor no Worker, lote de uma mensagem e `maxRetries` de três. Publicação após commit, recibos e obrigações permitem distinguir aceitação pela fila de processamento pelo consumidor.
- **R2 privado e Images**: upload direto assinado, leitura autorizada pelo Worker, suporte a `Range` no vídeo e transformação de imagens. O acervo público do mock é distribuído separadamente. Narração e montagem dos arquivos são trabalho de produção de conteúdo, fora da requisição do aluno.

## Modelos, acesso e consumo

| Etapa                       | Modelo e dependência                                                                                                                                                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filtro local de privacidade | Transformers.js, ONNX/WASM e `Xenova/bert-base-multilingual-cased-ner-hrl`. O navegador processa o texto localmente. A rota `/modelo-filtro/` obtém os artefatos da revisão fixada no Hugging Face; o primeiro carregamento precisa de rede e memória disponíveis.                                   |
| Busca do Tutor              | `@cf/baai/bge-m3` na indexação e consulta; pgvector recupera candidatos e `@cf/baai/bge-reranker-base` reordena os trechos. A carga usa a API REST com token próprio.                                                                                                                                |
| Segurança e resposta        | `@cf/cloudflare/clef-flash` na segurança e `@cf/google/gemma-4-26b-a4b-it` na resposta. No Worker o acesso é pelo binding `IA_TUTOR`.                                                                                                                                                                |
| Recomendação                | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` no adaptador de recomendação.                                                                                                                                                                                                                             |
| Avaliação separada          | `bun run avaliar-tutor` usa `@cf/openai/gpt-oss-120b` como juiz nesta revisão. Exige ambiente autorizado, sessões próprias, versões de conteúdo, regra e prompt, modelo e credenciais do juiz (`MIND_AVALIACAO_*` em `avaliacao/avaliar-tutor.ts`). O relatório demonstrativo do mock é ilustrativo. |

O objetivo do case é operar dentro das franquias gratuitas. O planejamento usou como referência diária 10 mil neurônios no Workers AI e cerca de 10 mil operações no Queues. Confirme os valores vigentes no painel da sua conta antes da carga.

- **IA:** indexação, uso interativo e avaliações compartilham a franquia da conta. Confira acesso aos modelos e reserve saldo para o percurso do avaliador. O binding `LIMITE_TUTOR` configura 10 chamadas por 60 segundos por chave, independentemente do saldo do provedor.
- **Filas:** uma mensagem consome operações de escrita, leitura e remoção; reentregas elevam o consumo.
- **Outros recursos:** confira CPU e requisições do Worker, armazenamento e operações R2, Images, Hyperdrive e computação do Neon. Ao atingir um limite, registre a etapa e aguarde disponibilidade ou autorização de custo.
