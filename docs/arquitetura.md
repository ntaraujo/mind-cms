# Arquitetura

## Princípios

1. **Módulos independentes.** Cada módulo tem uma responsabilidade, é dono das suas tabelas e só conversa com os outros por eventos ou pelo contrato público. Nenhum módulo lê tabela de outro nem chama função interna de outro.
2. **Eventos, nunca polling.** Nada consulta periodicamente para descobrir se algo mudou: nem servidor, nem front, nem integração.
3. **O tipo é a garantia.** O typecheck integral é a única verificação automática. O que o tipo garante não é validado de novo. Uma etapa que falha, falha; não há recuperação improvisada.
4. **Contrato antes de implementação.** A UI conhece só o contrato. O servidor real, o servidor mock e o mock no navegador são implementações do mesmo contrato.
5. **Uma porta só.** O painel admin usa a mesma API pública que integrações externas usam. Não existe rota interna escondida.
6. **Estado refeito, não remendado.** Mudança estrutural apaga o banco e recria pelo seed. Não existe migration para salvar dado de desenvolvimento nem rota para consertar estado intermediário.

## Peças e onde rodam

```
Navegador (PWA)                     Cloudflare                              Fora
───────────────                     ──────────                              ────
App aluno + painel admin  ──HTTP──► Worker (TanStack Start + API oRPC)
  filtro de dados pessoais            ├─ Effect: serviços dos módulos
  (transformers.js)                   ├─ Hyperdrive ──────────────────────► Postgres (Neon)
                          ◄──WS────── ├─ Durable Objects                     RLS + pgvector
                                      │    tempo real · QR · hash de senha
                                      ├─ Queues: eventos e webhooks
                                      ├─ R2: mídia
                                      └─ Workers AI: tutor, embeddings,
                                           reranker, segurança
Plataforma externa ──API/webhook───► (mesma API pública)
```

## Repositório

```
packages/
  contrato/        rotas, entradas, saídas e catálogo de eventos (oRPC + Zod). Nenhuma dependência de servidor.
  ui/              app do aluno e painel admin. Depende só de contrato.
  mock/            implementação do contrato em memória (navegador) e como servidor mock. Depende só de contrato.
  servidor/        Worker real. Um diretório por módulo em servidor/modulos/<nome>.
  seed/            história de demonstração e conteúdo fictício.
docs/              estado final, módulos, decisões. Fonte da verdade.
avaliacao/         casos e relatórios da avaliação do tutor.
```

Regra de dependência: `ui` e `mock` não importam `servidor`; módulos dentro de `servidor/modulos` não importam uns aos outros. Quebrar essa regra é motivo de reprovação na revisão.

## Contrato e as três implementações

- O pacote `contrato` define cada rota com entrada, saída e erros tipados, e o catálogo de eventos com o payload de cada um.
- `mock` implementa o contrato com dados em memória. Roda no navegador (desenvolvimento da UI sem servidor) ou como servidor HTTP (testes manuais de integração).
- `servidor` implementa o mesmo contrato com Postgres e Cloudflare.
- A UI escolhe a implementação por configuração. Se o servidor real divergir do contrato, o typecheck quebra.

Forma de trabalho: o front anda primeiro contra o mock. O back é escrito para cumprir o contrato que o front consolidou, e pode ser reescrito inteiro quando fizer mais sentido.

## Contexto de empresa e RLS

- Todo pedido autenticado gera um contexto tipado com usuário, empresa e papéis.
- No Effect, toda operação de banco exige esse contexto. Sem ele, não compila.
- Cada transação começa informando o contexto ao Postgres (`SET LOCAL` de empresa e usuário).
- Toda tabela com dado de empresa tem política RLS que filtra pela empresa do contexto. A aplicação conecta com um papel de banco sem `BYPASSRLS`, que não é dono das tabelas, e as tabelas usam `FORCE ROW LEVEL SECURITY`.
- Papel de plataforma (equipe Mind) tem políticas próprias e explícitas, nunca um atalho que desliga RLS.

## Eventos

- Um evento nasce na **mesma transação** que gravou o fato, numa tabela de saída (`eventos_saida`), com id único, tipo, versão, empresa e payload tipado pelo contrato.
- A publicação na fila acontece **só depois do commit definitivo**, por um único responsável no Effect (gancho pós-commit). Transação revertida, inclusive aninhada, descarta seus eventos. Uma publicação por tópico por transação; transações concorrentes não se misturam.
- O que roda depois do commit é só notificação e despertar de estado já persistido. Operação de negócio que pode falhar fica no fluxo tipado. A falha de uma notificação não impede as outras.
- Consumidores são idempotentes pelo id do evento: processar duas vezes não muda o resultado.
- Toda operação chega a um resultado definitivo (concluída, falhou, cancelada); toda espera tem prazo que produz resultado definitivo. Não existe varredura periódica da tabela de saída.
- O catálogo de eventos fica no contrato. Cada módulo documenta o que publica e o que consome (ver [`modulos/`](modulos/)).

## Configuração em camadas

Toda regra ajustável (prioridades, recomendações, questionários, textos exibidos, módulos ligados) resolve assim, do mais geral para o mais específico; o mais específico vence:

1. Padrão do código (calculado internamente).
2. Global da plataforma.
3. Empresa cliente.
4. Turma ou trilha.
5. Aluno.

Cada sobrescrita guarda **origem** (quem ou que sistema definiu), **validade** (quando expira e volta sozinha ao padrão) e **texto visível** (o que o aluno vê, ou nada). A origem é sempre registrada; mostrar ou não é decisão separada.

## Tempo real

Um Durable Object por empresa mantém os WebSockets do painel e de quem está online, e guarda o último evento entregue a cada conexão. Ao reconectar, a conexão recebe só o que perdeu.

## Mídia

Upload direto do navegador para o R2 com URL assinada; o banco guarda só a referência. Vídeo servido como MP4 com leitura por faixa, por domínio próprio; se passar por Worker, o cabeçalho `Range` é repassado. Conteúdo de curso nunca é público: links assinados com validade.

## Segredos

Chaves de IA, banco e assinatura de webhook ficam só em variáveis de ambiente do Worker. Nada no front, nada no repositório.
