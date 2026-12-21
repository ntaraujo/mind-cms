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

**Migrations e carga** (além das de cima)

| Nome | Para quê |
|---|---|
| `DATABASE_URL` | URL do Neon com o **dono** do banco. Usada pelas migrations e pela carga |
| `MIND_DEMO_SENHA_ALUNO`, `MIND_DEMO_SENHA_ADMIN`, `MIND_DEMO_SENHA_PLATAFORMA` | Senhas das contas de demonstração (aluna, admin da empresa e Laura Nascimento, da equipe da plataforma) |
| `MIND_DEMO_REFERENCIA` | Data e hora ISO com fuso do dia da demonstração (ex.: `2026-12-22T09:00:00-03:00`) |
| `MIND_DEMO_MIDIAS` | Manifesto JSON das mídias no R2 (formato no README, "Recriação local da demonstração") |
| `MIDIA_UPLOAD` | JSON de acesso ao R2 (`endpoint`, `bucketName`, `region` = `auto`, `accessKeyId`, `secretAccessKey`) |
| `MIND_CARGA_IA_CONTA`, `MIND_CARGA_IA_CHAVE` | Conta e chave do Workers AI, para os embeddings do Tutor |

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

## 5. Conteúdo de demonstração

_Passo em preparação em `docs/conteudo-demo.md` (mídias e manifesto)._ Antes da carga,
os vídeos e legendas precisam estar no bucket R2 `Midia` com as chaves descritas no
README, e o manifesto em `MIND_DEMO_MIDIAS`.

## 6. Carga das contas e da história de demonstração

Rode **uma vez**, com o banco migrado e ainda vazio:

```sh
bun run db:remoto:carregar-demonstracao
```

Cria as contas de demonstração (com as senhas das variáveis), as empresas, o
catálogo, a agenda, o progresso e indexa as aulas do Tutor pelo Workers AI. Não apaga
nada: se falhar no meio, recrie o banco no Neon, aplique as migrations de novo e
repita. Não insira dados à mão e não use dados pessoais reais.

## 7. Conferência rápida

1. O `deploy` imprime a `url` do stack.
2. Abra a `url`: a tela inicial e `/entrar` precisam carregar por HTTPS.
3. Entre com a conta de aluno e com a de plataforma.
4. `bun run alchemy logs --stage "$ALCHEMY_STAGE"` mostra erros do Worker.
5. Mande ao Nathan a URL, o SHA da `main` usado, o que funcionou e qualquer erro,
   sem nenhum segredo.
