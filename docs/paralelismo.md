# Paralelismo: worktrees, ambiente compartilhado e papéis

Regras para rodar vários implementadores ao mesmo tempo sem duplicar recursos e sem atropelar o trabalho dos outros.

## Worktrees e branches

- Cada issue tem **um implementador**, **um branch** `issue-<número>-<resumo>` e **um worktree próprio** fora do diretório principal, em `C:\Users\natha\AppData\Local\Temp\opencode\mind-issue-<número>`.
- O worktree nasce de `origin/main` atualizado. Ninguém edita o worktree de outro agente.
- O branch `main` é integrado pelo coordenador ou pelos subagentes de revisão e merge; implementadores nunca fazem merge.

## Postgres compartilhado

- Existe **um único servidor PostgreSQL 17 local** para todos os worktrees, rodando no cluster `C:\Users\natha\repos\mind-cms-privado\pgdata`, em `127.0.0.1:55432`, usuário `postgres`, autenticação `trust` restrita ao loopback (ambiente local de desenvolvimento).
- Binários em `C:\Program Files\PostgreSQL\17\bin` (`psql`, `createdb`, `dropdb`, `pg_ctl`, `initdb`). O serviço do Windows não é usado.
- Todos usam o mesmo servidor; cada issue usa um banco próprio no mesmo cluster, `mind_cms_issue_<n>`, para que o reset e as migrações de um agente não apaguem o banco de outro. O banco integrado da `main` e o banco do Neon ficam reservados para deploy/verificação conjunta.
- O comando de banco do projeto lê a URL do banco do ambiente (`DATABASE_URL`). Para trabalho local de uma issue, aponte `DATABASE_URL` para o banco dela no cluster compartilhado; para integração/deploy, use o Neon.
- Ninguém roda reset nem migration destrutiva no banco de outro worktree.

## node_modules e dependências

- O Bun (1.4.4) usa o cache global em `C:\Users\natha\.bun\install\cache` e materializa os arquivos dos pacotes por hardlink. O `node_modules` de cada worktree compartilha os mesmos blocos de disco do cache; não há cópia duplicada das dependências.
- Cada worktree roda `bun install` uma vez ao nascer (ou quando uma dependência mudar no branch). O `bun.lock` do branch é a fonte da verdade daquela issue.
- Quem adiciona dependência faz isso no `package.json` do pacote certo, roda `bun install` e commita `package.json` e `bun.lock` junto. O integrador resolve conflito de lockfile no branch do PR mais novo, preservando as dependências dos dois lados.

## Revisão e merge delegados

- Todo PR recebe um **revisor independente** em sessão nova, com contexto limpo: recebe só `AGENTS.md`, `docs/revisao.md`, a issue e o diff. O implementador nunca revisa o próprio PR.
- O PR é aberto antes de chamar o revisor. O revisor publica o parecer como comentário no PR no GitHub, identificado como **"Revisão independente — <plataforma/modelo>"**, e devolve a lista de problemas, ou aprova.
- O coordenador decide o que fazer com cada apontamento: aceita, pede esclarecimento ou recusa no PR o que estiver fora do escopo. A revisão orienta a decisão; a palavra final sobre escopo é do coordenador.
- Aprovado o PR, um subagente **integrador** (também de contexto limpo) faz o merge, roda `bun run typecheck` fechado na `main` atualizada e registra o commit resultante. Conflito de merge volta para o implementador do PR mais novo; o integrador não reescreve lógica.
- O coordenador acompanha pela fila de issues/PRs e não precisa ler código.

## Ordem de trabalho

- `docs/fases.md` diz as dependências e as lanes paralelas.
- Depois que a base do servidor (#4) entra, os módulos de back rodam todos em paralelo, cada um no seu banco do cluster compartilhado e no seu worktree.
- A lane de UI continua sequencial porque compartilha `packages/ui` e o contrato.
- Sem CI e sem testes automatizados: a verificação automática é o `bun run typecheck` integral fechado antes de cada push; o comportamento se prova pelo roteiro manual registrado no PR.
