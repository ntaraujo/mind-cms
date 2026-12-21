# Ordem de deploy do Mind CMS (modo real, Cloudflare + Neon)

Para o agente que roda no computador do Nathan e já tem as variáveis de ambiente.
Siga na ordem. Pare e avise o Nathan em qualquer passo que falhar ou que peça
decisão; não contorne.

**Regras fixas:** nunca escreva valores de segredos em arquivos versionados, logs ou
mensagens. Nada de `any`, `as`, `!`, `@ts-ignore` ou regra desligada se precisar mexer
em código. Nunca rode `db:local:reset` nem `db:local:recriar-demonstracao` contra o
Neon: eles só servem ao Postgres local e apagam o banco.

## 1. Código e ferramentas

```sh
git clone https://github.com/ntaraujo/mind-cms.git   # ou: git -C mind-cms pull origin main
cd mind-cms
git checkout main
bun --version        # o projeto fixa bun@1.4.4 (package.json "packageManager")
bun install --frozen-lockfile
bun run typecheck    # tem de dar zero erros
```

## 2. Variáveis de ambiente (só os nomes; valores ficam com o Nathan)

Ponha as variáveis num arquivo `.env` na raiz (o `.gitignore` já ignora `.env` e
`.env.*`) ou num arquivo fora do repositório, passado com `--env-file`.

**Deploy**

| Nome | Para quê |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Token do Alchemy. Precisa de permissão de Workers **e** de Secrets Store, porque o estado do deploy fica guardado na própria conta Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID` | Conta onde os recursos serão criados |
| `ALCHEMY_STAGE` | Nome do ambiente (ex.: `demo`). Sem ele, o Alchemy usa `live_<usuário>` |
| `MIND_APP_ORIGEM` | `https://mind-cms.<subdomínio-da-conta>.workers.dev`. O subdomínio aparece no painel da Cloudflare, em Workers |
| `DATABASE_URL_APP` | URL do Neon com o papel **`mind_app`** e senha. O Worker usa essa, via Hyperdrive |
| `BETTER_AUTH_SECRET` | Segredo da autenticação, 32 caracteres ou mais |
| `INTEGRACOES_CHAVE_PROTECAO` | Chave de proteção dos webhooks de integração |
| `MIDIA_CHAVE_LEITURA` | Chave das URLs assinadas de leitura de mídia |
| `MIND_PRAZO_TITULAR_DIAS` | Opcional. Prazo dos pedidos do titular, em dias |

Os três segredos são valores aleatórios. Gere cada um assim e guarde só no `.env`:

```sh
openssl rand -base64 48
```

**Migrations e cargas** (além das de cima)

| Nome | Para quê |
|---|---|
| `DATABASE_URL` | URL do Neon com o **dono** do banco. Usada pelas migrations e pela carga |
| `MIND_DEMO_SENHA_ALUNO`, `MIND_DEMO_SENHA_ADMIN`, `MIND_DEMO_SENHA_PLATAFORMA` | Senhas das contas de demonstração (aluna, admin da empresa e Laura Nascimento, da equipe da plataforma) |
| `MIND_DEMO_REFERENCIA` | Só no passo 6. Data e hora ISO com fuso do dia da demonstração (ex.: `2026-12-22T09:00:00-03:00`) |
| `MIND_DEMO_MIDIAS` | Só no passo 6. Manifesto JSON das mídias no R2: o conteúdo de `packages/seed/midias-demonstracao.json` |
| `MIDIA_UPLOAD` | Só no passo 6. JSON de acesso de escrita ao bucket R2 do deploy (`endpoint`, `bucketName`, `region` = `auto`, `accessKeyId`, `secretAccessKey`); como obter em `docs/conteudo-demo.md` |
| `MIND_CARGA_IA_CONTA`, `MIND_CARGA_IA_CHAVE` | Só no passo 6: account ID e token com permissão de Workers AI, para os embeddings do Tutor |

## 3. Banco no Neon

1. Use um banco **novo e vazio**. Confirme com o Nathan qual é antes de rodar.
2. Aplique as migrations com o dono do banco:
   ```sh
   bunx drizzle-kit migrate --config=drizzle.config.ts   # lê DATABASE_URL
   ```
   Elas criam a extensão `vector`, os papéis `mind_app` e `bem_estar_agregador`, as
   tabelas, a RLS e as permissões.
3. O papel `mind_app` nasce **sem senha**. Defina uma no Neon (painel, ou
   `ALTER ROLE mind_app PASSWORD '<senha>'` no console SQL do Neon) e use em
   `DATABASE_URL_APP`. O Worker recusa URL sem senha.
4. Se uma migration falhar, pare e mande o erro ao Nathan.

## 4. Deploy

```sh
bun run alchemy plan   --stage "$ALCHEMY_STAGE"    # confere sem criar nada
bun run alchemy deploy --stage "$ALCHEMY_STAGE"
```

O modo real é o padrão do `deploy` (`alchemy dev` é o local). O Worker sobe com o nome
`mind-cms` em `https://mind-cms.<subdomínio-da-conta>.workers.dev`, com UI e RPC na
mesma origem. O stack também cria as filas `FilaEventos` e `FilaEventosMorta`, o
bucket R2 privado `Midia`, a conexão Hyperdrive, os Durable Objects, o Workers AI do
Tutor, Images e o limite de taxa do Tutor.

**Custos:** Queues, Images e Workers AI podem exigir o plano pago da Cloudflare ou
cobrar por uso. Confira no painel antes do `deploy`; se precisar de plano pago,
pare e pergunte ao Nathan.

## 5. Contas de demonstração (dá para fazer já)

Com o banco migrado e vazio, carregue só as contas:

```sh
bun run db:remoto:seed-identidade   # lê DATABASE_URL_APP e MIND_DEMO_SENHA_*
```

Cria a aluna, a admin da empresa e a Laura Nascimento (equipe da plataforma), com as
senhas das variáveis. Com isso já dá para entrar; o catálogo fica vazio até o passo 6.
Não insira dados à mão e não use dados pessoais reais.

## 6. Conteúdo e história de demonstração

A carga completa cria as contas outra vez, então precisa de um banco **novo**, sem as
contas do passo 5. As mídias e o manifesto estão descritos em `docs/conteudo-demo.md`.
Na ordem:

1. **Banco novo.** Crie um projeto novo no Neon (painel, ou `neonctl projects create`
   com `NEON_API_KEY`). Um branch do banco atual não serve: ele copia as contas e os
   papéis, e a migration que cria `bem_estar_agregador` falha num branch onde o papel
   já existe. Ponha a URL do dono em `DATABASE_URL`.
2. **Migrations** do passo 3: `bunx drizzle-kit migrate --config=drizzle.config.ts`.
3. **Senha do `mind_app`** no banco novo, como no passo 3, e a URL nova em
   `DATABASE_URL_APP`.
4. **Mídias no R2** (`docs/conteudo-demo.md`, seções 2 e 3), com `MIDIA_UPLOAD` e
   `MIND_DEMO_MIDIAS` lido de `packages/seed/midias-demonstracao.json`:
   ```sh
   bun run midia:remoto:enviar-demonstracao
   ```
5. **Carga**, uma vez, com `MIND_DEMO_REFERENCIA`, `MIND_APP_ORIGEM`,
   `BETTER_AUTH_SECRET`, `MIND_DEMO_SENHA_*` e `MIND_CARGA_IA_*` também definidas:
   ```sh
   bun run db:remoto:carregar-demonstracao
   ```
   Cria contas, empresas, catálogo, agenda e progresso, confere as mídias no R2 e
   indexa as aulas do Tutor (embeddings pagos por uso, centavos). Não apaga nada: se
   falhar no meio, recrie o banco e repita.
6. **Trocar o banco do Worker:** atualize `DATABASE_URL_APP` no `.env` e no segredo do
   GitHub, e publique de novo (`bun run alchemy deploy --stage "$ALCHEMY_STAGE"` ou
   **Actions › Deploy › Run workflow**).

**Chave do Workers AI:** o Worker publicado usa o Workers AI pelo binding, sem chave.
Só a carga do passo 6 chama a API REST da Cloudflare: `MIND_CARGA_IA_CONTA` é o
mesmo account ID de `CLOUDFLARE_ACCOUNT_ID`, e `MIND_CARGA_IA_CHAVE` é um token de API
com permissão de Workers AI (pode ser o mesmo `CLOUDFLARE_API_TOKEN`, se ele tiver
essa permissão).

## 7. Conferência rápida

1. O `deploy` imprime a `url` do stack.
2. Abra a `url`: a tela inicial e `/entrar` precisam carregar por HTTPS.
3. Entre com a conta de aluno e com a de plataforma.
4. `bun run alchemy logs --stage "$ALCHEMY_STAGE"` mostra erros do Worker.
5. Mande ao Nathan a URL, o SHA da `main` usado, o que funcionou e qualquer erro,
   sem nenhum segredo.

## 8. Deploy automático pelo CI

Todo push na `main` (merge de PR incluído) roda `.github/workflows/deploy.yml`, que
também pode ser disparado à mão em **Actions › Deploy › Run workflow**. Ele instala
com o Bun do `packageManager`, roda `bun run typecheck` e faz
`bun run alchemy deploy --stage "$ALCHEMY_STAGE" --yes --no-input`. Um deploy espera o
anterior terminar. Como o estado do Alchemy fica na conta Cloudflare, o CI e o deploy
manual mexem na mesma pilha, desde que usem o mesmo `ALCHEMY_STAGE`.

O CI **não** roda migrations nem cargas: o passo 3 pede confirmação do banco e a
carga recria dados. Se um PR traz migration nova em `packages/servidor/migrations`,
aplique-a no Neon pelo passo 3 antes do merge.

Cadastre os segredos em **Settings › Secrets and variables › Actions › New repository
secret**, com o mesmo nome e o mesmo valor do `.env` do deploy manual:

| Segredo | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | o mesmo do `.env` (Workers e Secrets Store) |
| `CLOUDFLARE_ACCOUNT_ID` | o mesmo do `.env` |
| `ALCHEMY_STAGE` | o stage do deploy manual (ex.: `demo`); sem ele o CI para |
| `MIND_APP_ORIGEM` | o mesmo do `.env` |
| `DATABASE_URL_APP` | o mesmo do `.env` (papel `mind_app`) |
| `BETTER_AUTH_SECRET` | o mesmo do `.env` |
| `INTEGRACOES_CHAVE_PROTECAO` | o mesmo do `.env` |
| `MIDIA_CHAVE_LEITURA` | o mesmo do `.env` |
| `MIND_PRAZO_TITULAR_DIAS` | opcional; só se estiver no `.env` |

Use exatamente os valores do `.env`: um `BETTER_AUTH_SECRET` diferente derruba as
sessões abertas, e um `INTEGRACOES_CHAVE_PROTECAO` diferente deixa ilegíveis os
segredos de webhook já gravados. `DATABASE_URL` (dono do banco) e as variáveis do
passo 6 não vão para o GitHub.
