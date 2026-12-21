# Ordem de deploy do Mind CMS (modo real, Cloudflare + Neon)

Para o agente que roda no computador do Nathan e já tem as variáveis de ambiente.
Escrita em 21/12/2026 sobre a `main` em `3670c17`. Siga na ordem. Pare e avise o Nathan
em qualquer passo que falhar ou que peça decisão; não contorne.

**Regras fixas:** nunca escreva valores de segredos em arquivos versionados, logs ou
mensagens. Nada de `any`, `as`, `!`, `@ts-ignore` ou regra desligada se precisar mexer
em código. Não rode `db:local:reset` nem `db:local:recriar-demonstracao` contra o Neon:
eles só servem ao Postgres local e o primeiro é destrutivo.

## 0. Antes de começar: três bloqueios conhecidos

1. **workers.dev não funciona com o código de hoje.** Fora do modo dev, o
   `alchemy.run.ts` exige `MIDIA_DOMINIO` e publica o Worker num **domínio próprio**
   da conta Cloudflare. Ou o Nathan dá um domínio (zona na Cloudflare), ou o Worker
   precisa de uma mudança de código para usar o endereço `workers.dev`. Não faça essa
   mudança por conta própria: pergunte ao Nathan.
2. **Não existe seed para banco remoto.** A carga das contas de demonstração e do
   conteúdo (`packages/seed/src/recriar-local.ts`) só aponta para o Postgres local em
   `127.0.0.1:55432`. Depois do deploy o Neon fica com as tabelas vazias: sem contas,
   não há login. Isso precisa de decisão do Nathan antes de prometer a demo.
3. **Custos possíveis na Cloudflare:** o stack cria Queues, Durable Objects, R2,
   Hyperdrive, Images e Workers AI. Confira no painel se o plano da conta cobre cada
   um antes do `deploy`; se algum exigir o plano pago, pare e pergunte ao Nathan.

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

Coloque as variáveis num arquivo **fora do repositório** (ex.: `../mind-cms.env`) e passe
com `--env-file`. O `.gitignore` de hoje não lista `.env`, então um `.env` na raiz
poderia ser commitado por engano.

| Nome | Para quê |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Autenticação do Alchemy na conta Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID` | Conta onde os recursos serão criados |
| `ALCHEMY_STAGE` | Nome do ambiente (ex.: `demo`). Se faltar, o Alchemy usa `live_<usuário>` |
| `DATABASE_URL` | URL do Neon com o **dono** do banco. Só para as migrations (drizzle) |
| `DATABASE_URL_APP` | URL do Neon com o papel **`mind_app`** e senha. É o que o Worker usa via Hyperdrive |
| `MIDIA_DOMINIO` | Domínio próprio do Worker (ver bloqueio 1) |
| `MIND_APP_ORIGEM` | Origem HTTPS da aplicação (ex.: `https://<MIDIA_DOMINIO>`), usada no CORS do upload ao R2 |
| `BETTER_AUTH_SECRET` | Segredo da autenticação, 32 caracteres ou mais |
| `INTEGRACOES_CHAVE_PROTECAO` | Chave de proteção dos webhooks de integração |
| `MIDIA_CHAVE_LEITURA` | Chave das URLs assinadas de leitura de mídia |
| `MIND_PRAZO_TITULAR_DIAS` | Opcional. Prazo dos pedidos do titular, em dias |

Os segredos podem ser gerados com `openssl rand -base64 48`, guardados só no `.env`.

## 3. Banco no Neon

1. Use um banco **novo e vazio** do Neon. Confirme com o Nathan qual é antes de rodar
   qualquer coisa.
2. Aplique as migrations do repositório com o dono do banco:
   ```sh
   bunx drizzle-kit migrate --config=drizzle.config.ts   # lê DATABASE_URL
   ```
   As migrations criam a extensão `vector` (pgvector), os papéis `mind_app` e
   `bem_estar_agregador`, as tabelas, RLS e permissões. São 42 pastas em
   `packages/servidor/migrations`.
3. O papel `mind_app` é criado **sem senha**. Defina uma senha para ele no Neon (pelo
   painel ou com `ALTER ROLE mind_app PASSWORD '<senha>'` no console SQL do Neon) e use
   essa senha em `DATABASE_URL_APP`. O Worker recusa URL sem senha.
4. Não rode SQL além disso. Se uma migration falhar, pare e mande o erro ao Nathan.

## 4. Deploy

```sh
bun run alchemy deploy --stage "$ALCHEMY_STAGE" --env-file ../mind-cms.env
```

O modo real é o padrão do `deploy` (o modo mock/local é o `alchemy dev`). O stack
`mind-cms` cria: o Worker `Servidor` (UI e RPC na mesma origem, com
`VITE_CONTRATO=servidor`), as filas `FilaEventos` e `FilaEventosMorta` com o
consumidor, o bucket R2 `Midia` privado, a conexão Hyperdrive para o Neon, os
Durable Objects (`QrSessao`, `HashSenha`, `AgendaMind`, `NotificacoesDaEmpresa`),
Workers AI (`IA_TUTOR`), Images e o limite de taxa do Tutor.

Para conferir antes sem criar nada: `bun run alchemy plan --stage "$ALCHEMY_STAGE" --env-file ../mind-cms.env`.

O estado do Alchemy fica local (`Alchemy.localState()`), na pasta `.alchemy` do
repositório. Guarde essa pasta: sem ela, um próximo deploy não reconhece os recursos
criados (há `--adopt` para reimportar).

## 5. Dados de demonstração

Hoje não há como carregar contas e conteúdo no Neon pelo fluxo normal (bloqueio 2).
Não insira dados à mão no banco e não use dados pessoais reais. Volte ao Nathan com
essa situação.

As mídias: os 18 vídeos silenciosos estão em `packages/ui/public/midia` e são
servidos como arquivos estáticos do site. O bucket R2 nasce vazio.

## 6. Conferência rápida

1. O `deploy` imprime a saída `url` do stack. Ela também aparece no painel da
   Cloudflare, em Workers, no Worker `Servidor`.
2. Abra a `url` no navegador: a tela inicial e `/entrar` precisam carregar por HTTPS.
3. `bun run alchemy logs --stage "$ALCHEMY_STAGE"` mostra erros do Worker.
4. Mande ao Nathan: a URL, o SHA da `main` usado, o que carregou e qualquer erro, sem
   nenhum segredo.
