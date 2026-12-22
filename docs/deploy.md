# Como reproduzir e publicar o Mind CMS

Base conferida para servidor e publicação: `539d5222`. Para o mock local, use a versão com `demo:local` da [#281](https://github.com/ntaraujo/mind-cms/issues/281). Parta do [README](../README.md) e escolha **um** percurso. Use somente dados fictícios e recursos sob seu controle. Para avaliar a publicação existente, peça a URL e os acessos pelo canal privado da entrega e siga o [pré-voo](preflight-release.md).

| Objetivo                   | Caminho                                        | Primeiro insumo externo                                                                  |
| -------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Conhecer a interface       | Mock na aba                                    | Internet para instalar as dependências                                                   |
| Desenvolver com o servidor | Alchemy dev e PostgreSQL isolado               | Cluster com pgvector e segredos locais; a carga completa também acessa R2 e Workers AI   |
| Publicar uma cópia própria | Neon → Cloudflare → mídias → carga → validação | Projeto novo no Neon e conta Cloudflare habilitada para os recursos da [stack](stack.md) |

## Preparar o código

Na raiz de um clone limpo, registre o SHA. Comandos em PowerShell; instale o Bun indicado em `package.json`.

```powershell
git rev-parse HEAD
bun --version
bun install --frozen-lockfile
bun run typecheck
```

Esperado nesta base: Bun 1.4.4, sete projetos e zero erros. Injete variáveis no processo por gerenciador de segredos ou arquivo privado fora do clone. Os exemplos pressupõem variáveis já exportadas no shell. Mantenha separados os ambientes de desenvolvimento, migração, carga e publicação. Nunca exponha chaves em `VITE_*`, histórico de comandos, logs, capturas ou commits.

## Mock

```powershell
bun run demo:local
```

Digite uma senha fictícia descartável de 8 a 128 caracteres no prompt oculto. Use uma senha exclusiva para essa execução: quem tem acesso ao navegador consegue ler os hashes do mock. O Vite escuta apenas em `127.0.0.1`. Abra o endereço exibido, normalmente `http://127.0.0.1:3000/`, e entre com a senha escolhida e um destes e-mails fictícios:

- **Marina · Aluno**: `marina.duarte@lumen.example`
- **Renata · Admin da empresa**: `renata.azevedo@lumen.example`
- **Laura · Plataforma**: `laura.nascimento@mind.example`

Saia para trocar de perfil. Recarregar reinicia a sessão e os dados em memória na aba. Para escolher outra senha, encerre com `Ctrl+C` e repita o comando. O mock simula o Tutor e usa busca lexical. Para avaliar persistência, autorização no banco e IA real, use o servidor. A senha local vale apenas nesta demo.

Para integração HTTP isolada, `bun run packages/seed/src/mock-http-local.ts` expõe RPC e mídia em `http://127.0.0.1:8788`; reiniciar o processo recria o estado. A UI em modo `servidor` procura `/rpc` na própria origem. Subir o mock HTTP em outra porta, por si só, mantém o cliente da aba inalterado.

## Desenvolvimento com servidor

1. Reserve um cluster PostgreSQL local **novo e descartável**, com pgvector disponível, em `127.0.0.1:55432`. O código local pressupõe acesso sem senha para `postgres`, `mind_app` e `mind_dispatcher_vinculo`. Restrinja a autenticação local ao loopback de uma máquina isolada. Os papéis são compartilhados pelo cluster.
2. Defina `MIND_ISSUE` com um inteiro positivo de até dez dígitos, sem zeros à esquerda. O destino é `mind_cms_issue_<número>`. Confira que esse nome está livre. Exporte os três segredos da aplicação descritos abaixo e as senhas dos perfis.
3. Escolha uma preparação **somente no cluster descartável e com o destino ainda inexistente**. Para login, `bun run db:local:reset` cria o banco e aplica as migrations; depois `bun run db:local:seed-identidade` cria as contas. Para história completa, use exclusivamente `bun run db:local:recriar-demonstracao`, após preparar as variáveis da carga, a origem local, os objetos no R2 e o acesso REST ao Workers AI. Ambos os comandos de recriação executam exclusão de banco se o destino existir. **Pare diante de qualquer dado existente.**
4. Execute `bun run alchemy dev` e use a origem anunciada pelo processo. A pilha define `VITE_CONTRATO=servidor`, estado em disco, Hyperdrive local e URL local do dispatcher a partir de `MIND_ISSUE`. Verifique a origem efetiva, o carregamento do Worker e `/rpc/identidade/sessaoAtual`. O bucket de desenvolvimento é local e o R2 usado pela carga via S3 é externo; os objetos de um não são sincronizados com o outro. Inferência real requer acesso ao provedor.

Limite desta revisão: a [#269](https://github.com/ntaraujo/mind-cms/issues/269) registra HTTP 500 no Windows ao importar o WASM do selo (`index_bg.wasm`) em Alchemy dev. A proposta do [PR #270](https://github.com/ntaraujo/mind-cms/pull/270) está fora de `539d5222`. Registre essa etapa como bloqueada se o erro ocorrer. A UI mock e o Worker hospedado têm processos de inicialização distintos.

## Publicação própria: variáveis

Os nomes abaixo correspondem a [`alchemy.run.ts`](../alchemy.run.ts) e ao [workflow](../.github/workflows/deploy.yml). Use os mesmos valores na operação manual e nos segredos do Actions da **sua** cópia, caso habilite o CI.

| Variável de publicação                          | Como preencher                                                                                                                                                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Conta própria e token restrito a ela, com permissões para os recursos da pilha, incluindo Workers, Secrets Store para o estado, R2, Hyperdrive e Queues. Confira habilitação, limites e custos antes de provisionar. |
| `ALCHEMY_STAGE`                                 | Nome estável e explícito do ambiente. Confira que o nome fixo do Worker `mind-cms` está livre na conta. Trocar apenas o stage não isola esse nome.                                                                   |
| `MIND_APP_ORIGEM`                               | Origem HTTPS exata, sem caminho ou barra final: `https://mind-cms.<subdomínio-da-sua-conta>.workers.dev`. Usada no CORS de upload e na carga.                                                                        |
| `DATABASE_URL_APP`                              | URL PostgreSQL com senha de `mind_app`, para a origem do Hyperdrive.                                                                                                                                                 |
| `DATABASE_URL_DISPATCHER`                       | URL PostgreSQL direta com senha exclusiva de `mind_dispatcher_vinculo`, para o mesmo banco.                                                                                                                          |
| `BETTER_AUTH_SECRET`                            | Segredo aleatório de pelo menos 32 caracteres. Preserve entre publicações para manter as sessões.                                                                                                                    |
| `INTEGRACOES_CHAVE_PROTECAO`                    | 32 bytes aleatórios em base64url sem preenchimento, 43 caracteres, conforme `chaveWebhookSchema`. Preserve para abrir segredos de webhook já gravados.                                                               |
| `MIDIA_CHAVE_LEITURA`                           | Segredo aleatório independente para assinar leituras de mídia.                                                                                                                                                       |
| `MIND_PRAZO_TITULAR_DIAS`                       | Opcional: inteiro positivo para os quatro tipos de pedido. Ausente, o contrato define 15 dias.                                                                                                                       |

Gere cada segredo separadamente em cofre seguro. Mantenha `DATABASE_URL` (dono), senhas de demonstração e credenciais operacionais de mídia e IA fora do workflow.

### 1. Neon e migrations

Para instalação limpa, crie um projeto próprio vazio. Um branch clonado pode herdar dados e papéis; a sequência inclui criação de papéis no cluster. Para uma **atualização**, preserve o banco, confira backup e ensaie o avanço em cópia autorizada. Compare histórico Drizzle por nome, ordem, timestamp e SHA-256 com os arquivos da revisão. Pare se houver divergência, inclusive de finais de linha. Aplique apenas a sequência pendente já revisada, sem repetir a carga.

1. Confirme na conta Neon projeto, branch, endpoint direto de leitura e escrita, porta, banco e papel. Use TLS com certificado verificado, senhas codificadas para URL e o mesmo destino nas três conexões. Exporte `DATABASE_URL` do proprietário apenas para migration e carga. Ele precisa poder criar a extensão `vector`, papéis, policies e funções previstas nas migrations.
2. Na raiz, execute `bunx drizzle-kit migrate --config=drizzle.config.ts`. Confira o histórico após commit. A referência tem **48 migrations** em `packages/servidor/migrations`. Na demonstração a evolução foi 42 → 47 via Drizzle Kit e 47 → 48 pelo migrador Drizzle de `node-postgres`, após conferir o histórico. São duas etapas históricas da mesma sequência.
3. Provisione senhas **distintas** nos papéis LOGIN existentes `mind_app` e `mind_dispatcher_vinculo`. Para papel restrito criado por migration, siga o [procedimento Neon](https://neon.com/docs/manage/roles#create-a-restricted-role-without-exposing-its-password). Na primeira provisão do dispatcher foi necessário bloquear login durante a inicialização da senha, concluir a geração definitiva e a sincronização do endpoint e restaurar LOGIN. Preserve os privilégios da migration. Confirme cada conexão separadamente antes de cadastrar as URLs.
4. Confira `NOBYPASSRLS`, proprietários, isolamento por empresa, ENABLE/FORCE RLS e grants. A aplicação usa contexto transacional; o dispatcher tem leitura limitada da obrigação pendente e atualização de `prova_vinculo`. A função `identidade_vinculo_ativo` usa `mind_identidade_vinculo` sem login. Nunca forneça o dono ao Worker nem atribua esses papéis a `mind_app`.
5. A última migration, `20261222080624_bem_estar_agregados`, instala `public.bem_estar_ler_agregados(timestamptz,timestamptz,text)`. Confira `SECURITY DEFINER`, `row_security=on`, `search_path=pg_catalog, pg_temp`, proprietário `bem_estar_agregador` NOLOGIN/NOBYPASSRLS, quatro policies por empresa, 19 colunas de leitura e EXECUTE somente para proprietário e `mind_app`. Confira a remoção dos privilégios temporários. A flag da empresa depende de operação administrativa separada.

### 2. Provisionar e conferir a pilha

```powershell
bun run alchemy plan --stage "$env:ALCHEMY_STAGE"
bun run alchemy deploy --stage "$env:ALCHEMY_STAGE"
```

Revise o plano antes do segundo comando. Interrompa diante de substituições inesperadas, colisões, permissões ausentes ou cobrança sem autorização. O estado hospedado é da conta Cloudflare. Evite operações simultâneas de CI e terminal.

Confira a URL retornada, o Worker, `CONEXAO_BANCO`, `DATABASE_URL_DISPATCHER`, `MIDIA`, `MIDIA_UPLOAD`, `MIDIA_ORIGEM`, `MIDIA_IMAGENS`, filas e consumidores, `AGENDA`, `QR_SESSAO`, `HASH_SENHA`, `NOTIFICACOES`, `IA_TUTOR` e `LIMITE_TUTOR`. No painel do Hyperdrive, compare **a origem efetiva** com o endpoint, porta, banco e papel esperados. O Alchemy extrai esses campos e a senha de `DATABASE_URL_APP`; a query string da URL não é repassada como configuração da origem. Em troca de destino confira também o dispatcher e os segredos do CI. Um deploy verde sozinho não confirma qual banco recebe as consultas.

O bucket `Midia` é privado. A origem de leitura vem de `Worker.URL`. O CORS de produção permite `PUT` da origem configurada com `content-type` e `if-none-match`. A credencial S3 gerada pelo Alchemy para o Worker e a credencial de carga local têm ciclos de vida distintos.

### 3. Escolher a carga uma única vez

Em banco migrado e **sem dados de aplicação**, defina `MIND_DEMO_SENHA_ALUNO`, `MIND_DEMO_SENHA_ADMIN` e `MIND_DEMO_SENHA_PLATAFORMA` com senhas próprias de 8 a 128 caracteres. Os perfis fictícios e seus e-mails estão em `packages/servidor/modulos/identidade/carga.ts`. Use `/entrar` com a senha do respectivo perfil.

- **Somente identidade**: `bun run db:remoto:seed-identidade` usa `DATABASE_URL_APP` e as três senhas. Pare aqui para validar login sem catálogo.
- **Case completo**: pule o seed de identidade. A carga completa já cria as contas. Mantenha `DATABASE_URL`, `DATABASE_URL_APP`, `BETTER_AUTH_SECRET`, `MIND_APP_ORIGEM` e as três senhas disponíveis ao processo de carga.

Antes de iniciar a carga completa, prepare os [insumos de conteúdo](conteudo-demo.md):

| Variável                                     | Insumo                                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MIND_DEMO_REFERENCIA`                       | Data e hora ISO com fuso próximas ao dia de uso. Agenda, prazos e recortes históricos dependem dela.                                                                                                    |
| `MIND_DEMO_MIDIAS`                           | Conteúdo JSON de `packages/seed/midias-demonstracao.json`, com mapa de arquivos, gravação e links HTTPS. Confira os destinos antes de usar em sessão real.                                              |
| `MIDIA_UPLOAD`                               | JSON S3 do bucket efetivamente criado: `endpoint`, `bucketName`, `region` igual a `auto`, `accessKeyId`, `secretAccessKey`. Restrinja ao bucket, com escrita de objetos e leitura para HEAD e legendas. |
| `MIND_CARGA_IA_CONTA`, `MIND_CARGA_IA_CHAVE` | Conta e token com acesso ao Workers AI pela API REST para embeddings BGE-M3. Verifique a franquia antes de iniciar a carga.                                                                             |

```powershell
$env:MIND_DEMO_MIDIAS = Get-Content -Raw -Encoding utf8 packages/seed/midias-demonstracao.json
bun run midia:remoto:enviar-demonstracao
```

Confira os 38 objetos esperados (19 MP4 e 19 VTT) a partir de `packages/ui/public/midia`. O script deriva as chaves a partir de ID e nome. A carga verifica tamanho, ETag e MIME (`video/mp4`, `text/vtt`) por HEAD e lê legendas. A simples presença de arquivos no clone ou no bucket não comprova a correspondência das chaves e metadados.

Há uma etapa **separada** para gerar metadados públicos. Com `MIND_DEMO_MIDIAS` exportado, passe ao script dois caminhos absolutos, nesta ordem: o JSON de durações medido externamente e um arquivo novo em pasta existente fora do repositório. Exemplo para quem já dispõe das medições:

```powershell
bun run packages/seed/src/preparar-midias-publicas.ts "C:\medicoes\duracoes-videos.json" "C:\medicoes\midias-publicas.json"
```

A projeção exclui os links das sessões. Nesta base, o arquivo medido e `packages/ui/public/midia/midias-publicas.json` estão ausentes; distribuição e leitura dessa projeção pelos hosts continuam pendentes. O envio ao R2 e a carga abaixo usam o manifesto diretamente.

```powershell
bun run db:remoto:carregar-demonstracao
```

A carga prepara identidades, entra como plataforma, grava a história e indexa o acervo. Ela proíbe publicação e coordenação de eventos da aplicação. Valide fila e agenda depois, por um fato novo no fluxo oficial. Se alguma etapa falhar, preserve o estado parcial, registre apenas etapa e categoria sanitizadas e interrompa. Para novo ensaio limpo use outro ambiente vazio. Confira as [diferenças da demonstração e o aceite](preflight-release.md) antes de compartilhar o acesso.

## CI

Para ganhar velocidade, a equipe adiou a **automação de testes nos PRs**. As regras inegociáveis dos PRs incluem typecheck integral antes do push, formatação, contrato único, segurança e isolamento, revisão independente e validação manual dos fluxos. O [Tear externo](stack.md) ajudou a reproduzir cenários específicos com relógio controlado.

Em **21/12/2026** o coordenador autorizou a publicação da `main` pelo GitHub Actions. O workflow executa o typecheck integral e publica via Alchemy.

No seu repositório, configure em **Settings → Secrets and variables → Actions** os nomes da tabela de publicação. O [Deploy](../.github/workflows/deploy.yml) dispara em push na `main` (inclusive merge) ou manualmente em **Actions → Deploy → Run workflow**. Confira a revisão selecionada. O grupo `deploy-cloudflare` evita execuções concorrentes, com `cancel-in-progress: false`. O job em Ubuntu tem limite de 30 minutos e permissão de leitura de conteúdo.

O workflow instala o Bun indicado no `package.json`, executa `bun install --frozen-lockfile`, `bun run typecheck` e `bun run alchemy deploy --stage "$ALCHEMY_STAGE" --yes --no-input`. Exige stage e remove a variável opcional de prazo quando vazia. Migrations, credenciais dos papéis, envio de mídia, carga, formatação, Tear e aceite manual ficam fora do job. Coordene o avanço compatível do banco **antes** de publicar código que dependa dele. Depois confira a execução, a versão servida e o [pré-voo](preflight-release.md).
