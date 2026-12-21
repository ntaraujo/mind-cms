# Handoff para Claude — investigação com Tear no Mind CMS

**Corte: 21/12/2026.** Seis issues de frontend corrigidas, revisadas por outro agente e integradas. O ponto de reprodução comum é [`df9b062`](https://github.com/ntaraujo/mind-cms/commit/df9b062c33e2c0e2beef7cdede36f8125a9561f7), último dos seis merges. Os ensaios originais rodaram em branches e revisões diferentes. Comece nessa base, registre os resultados e só então compare com a `main` atual. Durante o empacotamento, a [comparação com `1fce4ed`](https://github.com/ntaraujo/mind-cms/compare/df9b062...1fce4ed) já mostrava 142 commits a mais, inclusive mudanças em Tutor, dashboard, aulas e notificações.

## 1. Preparar duas pastas irmãs

Use um diretório novo, fora de uma worktree do produto. Os comandos a seguir usam PowerShell. Em Linux/macOS, use `export TEAR_LAB="$PWD"` no lugar da atribuição PowerShell. O ambiente originalmente validado foi Windows x64, Bun 1.4.4, Node 24.19, Tear 0.4.0, Effect 4.2.1 e Chromium Headless Shell 1234 (Playwright Core 1.62.1). O lockfile do laboratório inclui TypeScript para o ensaio externo. A verificação do produto usa os comandos nativos do Bun.

```powershell
git clone --single-branch --branch handoff/tear-2026-12-21 https://github.com/ntaraujo/mind-cms.git tear
git clone --single-branch --branch main https://github.com/ntaraujo/mind-cms.git mind-cms
git -C mind-cms switch --detach df9b062c33e2c0e2beef7cdede36f8125a9561f7
bun install --cwd mind-cms --frozen-lockfile
bun run --cwd mind-cms typecheck
Set-Location tear
bun install --frozen-lockfile
bun run playwright-core install chromium --only-shell
bun preparar.mjs
$env:TEAR_LAB = (Get-Location).Path
bun run tear doctor
```

Se o laboratório já estiver clonado, pule a primeira linha. Execute `preparar.mjs` **uma vez por instalação limpa**: ele cria o link local `tear/node_modules/react` para o React da UI. Os pontos de entrada JSX gerados no cache precisam desse link. O script falha se o destino já existe. A cada novo terminal, defina `TEAR_LAB` com a raiz absoluta de `tear/` para o build Vite do Tutor. Rode os comandos seguintes em `tear/`. Para as gravações, abra o `index.html` local da pasta de registro ou use `bun run tear view sala/registro`. Os dados são fictícios.

## 2. Reproduzir antes de expandir

Comece por estes comandos. Leia [REPLAYS.md](REPLAYS.md) para repetições exatas e exceções. Compare os passos executados, as ações e os estados cobertos. Um resultado com zero passos é inconclusivo para navegação.

```powershell
bun test agenda/convite.test.js
bun run tear test painel/apresentacao.tear.ts progresso/trechos.tear.ts configuracao/camadas.tear.ts conteudo/publicacao.tear.ts presenca/maquina.tear.ts --runs 3 --jobs 2
bun run tear test sala/sala.tear.tsx sala/encerramento.tear.tsx --runs 2 --jobs 2
bun run tear test notificacoes-ui/ordem.tear.tsx --runs 50
bun run tear test aula-ui/retorno-curso.tear.tsx --runs 12
bun run tear test tutor-ui/revisao.tear.tsx --runs 40
```

O laboratório importa o código pela pasta irmã `mind-cms/`. Verifique `git -C ../mind-cms rev-parse HEAD` antes de atribuir um resultado a uma revisão. Ao mudar de base, use apenas o clone descartável de validação, confirme que está limpo, faça `git -C ../mind-cms fetch origin main`, compare os diffs e atualize o checkout. Instale com lock congelado se os manifests mudarem. Use `TEAR_NO_BUILD_CACHE=1` ao comparar revisões de componentes. Os comandos de regressão são externos. O pedido original reserva o QA visual, as contas de demonstração e o fluxo completo com servidor para a [issue #27](https://github.com/ntaraujo/mind-cms/issues/27).

## 3. O que mudou no produto

Cada linha representa uma issue, incluindo os desdobramentos encontrados nas revisões. Os links levam ao código, à análise de responsabilidade e às evidências originais.

| Issue / PR / merge | Como provocar e o que observar | Ensaio |
|---|---|---|
| [#125](https://github.com/ntaraujo/mind-cms/issues/125) · [#129](https://github.com/ntaraujo/mind-cms/pull/129) · `cc04238` | Abrir a sala antes do evento e avançar o relógio. O QR aparece no início; sessão e alerta saem no fim. | `sala/` |
| [#127](https://github.com/ntaraujo/mind-cms/issues/127) · [#130](https://github.com/ntaraujo/mind-cms/pull/130) · `bb4c32c` | Título com quebra de linha corrompia o ICS. Verificar escape de texto e um VEVENT por sessão. A propriedade atual gera LF e CRLF; acrescente CR isolado e LOCATION na próxima exploração. | `agenda/convite.test.js` |
| [#124](https://github.com/ntaraujo/mind-cms/issues/124) · [#131](https://github.com/ntaraujo/mind-cms/pull/131) · `1f306fb` | Inscrição fora do período e presença dentro dele geravam “9 presentes de 0 inscritos”. As contagens têm datas independentes. A UI deve exibi-las separadamente. | `painel/apresentacao.tear.ts`, React renderizado em HTML |
| [#133](https://github.com/ntaraujo/mind-cms/issues/133) · [#136](https://github.com/ntaraujo/mind-cms/pull/136) · `48493fb` | Ler → confirmar presença → chegar a resposta antiga de leitura. Atualizar `lidaEm` preservando a remoção da ação. Ver também [#143](https://github.com/ntaraujo/mind-cms/pull/143). | `notificacoes-ui/ordem.tear.tsx` |
| [#141](https://github.com/ntaraujo/mind-cms/issues/141) · [#142](https://github.com/ntaraujo/mind-cms/pull/142) · `a54769e` | Dupla confirmação de exclusão, fechar diálogo e enviar com Enter. Uma solicitação por vez. `agenda: falhou` indica falha ao cancelar a retenção após DELETE; remover a conversa. Distinguir erro tipado e ausência de resposta conclusiva. Conferir integração com [#100](https://github.com/ntaraujo/mind-cms/pull/100). | `tutor-ui/revisao.tear.tsx` |
| [#132](https://github.com/ntaraujo/mind-cms/issues/132) · [#137](https://github.com/ntaraujo/mind-cms/pull/137) · `df9b062` | Concluir A, navegar para B ou para o curso, voltar a A antes da resposta. B permanece disponível. Pendência, erro e certificado pertencem a A. Separar pedido sem confirmação de falha de atualização após sucesso. | `aula-ui/`, provedor no layout do aluno |

## 4. Cobertura histórica e riscos

Os números vêm das rodadas originais, com configurações diferentes por alvo. Use-os para escolher cenários. Eles medem execuções e passos, sem estimar percentual de linhas ou garantir ausência de defeitos.

| Pasta | O que foi exercitado | Limite ou próximo risco |
|---|---|---|
| `progresso/` | 700 sequências / 8.400 passos de trechos e avanço; 150 / 3.600 de cursos, jornadas, certificados e presença. Funções reais de domínio e mock com catálogo do seed. | Concorrência de gravação, certificado duplicado e perda de resposta após commit. |
| `configuracao/` | 1.000 / 13.500 no resolvedor; 300 / 4.200 nas rotas mock. | Mudanças concorrentes em camadas e expiração. |
| `presenca/` | 400 / 4.000 em estados e limites de horário; 200 / 2.000 no credenciamento mock. | `qr.system.ts` + `qr-worker.ts` pararam em `Cannot find package 'cloudflare:workers'` no Windows, zero passos. Verificar workerd, RPC, KV, giro e reabertura separadamente. |
| `conteudo/` | 450 / 5.000 em publicação e versões; 500 / 6.000 em sobreposições no mock. | Verificar publicação concorrente com edição e falhas antes/depois da persistência real. |
| `painel/` e `sala/` | 100 sequências na apresentação; relógio virtual no Chromium para sala. | Capturas responsivas, servidor e QR reais. |
| `catalogo-ui/` | 20 / 240 em filtros locais e navegação; 20 / 160 em resposta tardia, com 10 entregas após a saída. | Qualidade da busca e integração de dados reais. |
| `notificacoes-ui/` | 50 / 96 após a correção. | WebSocket, reconexão, eventos repetidos e atualização da caixa em paralelo. |
| `aula-ui/` | Rodada inicial 30 / 240. Retornos por B e pelo curso, 12 sequências cada, sucesso, erro e certificado. Exceção e rejeição de atualização exercitadas. | A rejeição de `router.invalidate()` foi injetada. Conferir loader real, foco, vídeo, recarga e saída do layout do aluno. |
| `tutor-ui/` | Painel direto 5 / 10, navegação com resposta tardia e replay de 30 trocas; apagamento final 40 / 240 com oito resultados. | O `Sheet` fechado montou; abertura por clique/teclado atingiu o prazo. Fechamento, cancelamento durante streaming e troca de aula seguem pendentes. |

O serviço do Tutor e o limite do worker foram simulados com mensagens sintéticas. O worker real tentou baixar um modelo do Hugging Face e o Tear bloqueou a rede externa com `unhooked-traffic`. Mantenha os dados fictícios e a rede isolada. O ensaio não certifica privacidade, IA real ou retenção no banco. Os ensaios com mock não comprovam transações PostgreSQL/Neon. O adaptador determinístico de banco identificado era MySQL. Preserve a distinção entre código real, cliente simulado e falha injetada.

## 5. Próxima rodada sugerida

1. Reproduza os seis caminhos na base registrada e em `main`. Separe incompatibilidade do ensaio, zero passos, falha legítima do produto e regressão. Registre SHA, comando, sistema, contagem de passos e estado observado.
2. Priorize notificações com reconexão e ações simultâneas, avanço do vídeo e Tutor ao trocar de aula. Depois cubra inscrição na última vaga, publicação concorrente, revogação de consentimento em voo, webhook repetido e alterações concorrentes de configuração. Esses cenários foram propostos; a terceira rodada completa ficou pendente.
3. Comece com poucas ações. Acrescente uma variável por rodada: erro, cancelamento, atraso ou ordem. Para hosts locais que declaram concorrência, comece com duas ações. Use `--schedule random` ou `pct` somente com scheduler compatível. Em componentes, controle as respostas da API e o relógio. Use `w.collect` e `cover` para exigir estados críticos. Confirme sensibilidade com o modo `--plant-bug` somente nos alvos que declaram `bug`; compare com `--fixed`.
4. Para uma investigação curta, selecione os arquivos pelo diff e seus consumidores. Tear 0.4.0 aceita alvos, `--test`, `--runs`, `--max-steps` e `--time`; a seleção por Git é externa. `--time` limita novas tentativas, enquanto a atual e a redução podem continuar. Para exploração profunda, aumente passos e sementes progressivamente. A classificação propriedades → sequências → concorrência → componentes → falhas → sistema é uma convenção desta investigação.
5. Ao confirmar um defeito, procure issue/PR sobreposto e leia o [AGENTS.md do produto](https://github.com/ntaraujo/mind-cms/blob/main/AGENTS.md), decisões e módulo. Registre o contraexemplo, o que deveria permanecer verdadeiro e a análise exigida antes de corrigir. Trabalhe em branch própria do produto. Reproduza antes/depois com `--twice`, rode `bun run typecheck` integral e `bun fmt --no-script --check` nos arquivos alterados. Solicite revisão independente, confira a composição sobre a base atual e comunique o SHA ao coordenador. Confirme autorização vigente antes de publicar ou integrar mudanças.

O usuário autorizou Tear externo e delegação a agentes Terra. Nesta sessão o coordenador usou OpenCode/GPT-6.3 Astra e investigadores e revisores GPT-6.1 Terra separados. O projeto manteve CI e testes automatizados fora da `main`. Mantenha este ramo independente, sem merge no produto. A [#140](https://github.com/ntaraujo/mind-cms/pull/140) habilitou o store nativo do Bun. Reutilize checkouts disponíveis, preserve trabalhos paralelos e evite instalações sobre links manuais antigos. O usuário pediu continuidade do desenvolvimento durante diagnósticos de disco.

## Skills sugeridas

- [Tear oficial](https://raw.githubusercontent.com/anomalyco/tear/dev/skills/tear/SKILL.md): escolha de camada, geração e redução. A documentação `dev` pode avançar; confira `bun run tear test --help` da versão fixada.
- [Componentes](https://github.com/anomalyco/tear/blob/dev/web/book/src/content/docs/mbt/components.mdx), [execução e replay](https://github.com/anomalyco/tear/blob/dev/web/book/src/content/docs/mbt/guided-runs.mdx) e [pins](https://github.com/anomalyco/tear/blob/dev/web/book/src/content/docs/guides/regression-pins.mdx). Pins e exportação para CI ficaram como proposta.
- Se disponíveis no ambiente do agente: `systematic-debugging` e `root-cause-tracing` para bloqueios, `receiving-code-review` para pareceres e `verification-before-completion` para comprovar a entrega.
