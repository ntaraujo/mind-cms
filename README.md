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

### Geração das aulas em vídeo

A produção depende de autorização para fontes, ferramentas e execução, conforme
a [#154](https://github.com/ntaraujo/mind-cms/issues/154). Os vídeos e a fonte
tipográfica ficam separados do repositório. Use uma fonte com licença e
autorização de uso e distribuição verificadas; Arial Regular local é uma
candidata cuja autorização ainda precisa de comprovação.

Com Bun, as dependências do workspace e `ffmpeg` disponível no PATH, prepare:

- O roteiro `packages/seed/conteudo/demonstracao/roteiros-aulas.json`, com as
  18 aulas do catálogo e seus 95 slides previstos para esta produção. Cada
  entrada contém `slug` e `slides`; cada slide tem
  `indice` inteiro sequencial começando em 1, `titulo`, `visual` e `narracao`
  preenchidos. O gerador valida os 18 slugs e os slides, mas não exige o total
  de 95. O campo `visual` é validado; a composição atual usa o título no slide.
- Um WAV por slide em `<pasta-wav>/<slug>/<indice-com-quatro-dígitos>.wav`,
  por exemplo `0001.wav`. Cada arquivo deve conter PCM linear de 16 bits,
  mono, 24.000 Hz, com amostras não vazias. A narração do JSON fornece o texto
  da legenda; áudio e texto devem corresponder.
- Um diretório temporário do sistema fora do repositório e no mesmo volume do
  destino; a pasta-pai do destino deve existir e o destino deve ser novo.
  Uma tentativa usa diretório temporário próprio e preserva seus arquivos.

Formato de uma entrada do roteiro, a repetir para cada aula e slide:

```json
[
  {
    "slug": "<slug-da-aula>",
    "slides": [
      {
        "indice": 1,
        "titulo": "<título>",
        "visual": "<descrição visual>",
        "narracao": "<fala correspondente ao WAV>"
      }
    ]
  }
]
```

Execute a partir da raiz do repositório, substituindo os argumentos pelos
caminhos autorizados e pelo prazo inteiro do lote em milissegundos, de 1 a
2.147.483.647:

```powershell
bun packages/mock/scripts/gerar-videos.ts "<fonte.ttf>" "<pasta-wav>" "packages/seed/conteudo/demonstracao/roteiros-aulas.json" "<pasta-saida-nova>" <prazo-lote-ms>
```

O processo prepara os pares `<slug>.mp4` e `<slug>.vtt` numa pasta de lote;
fonte e arquivos de trabalho ficam em pasta separada dentro do temporário.
Ao fim, move o lote completo para o destino. A preparação dos metadados públicos é uma operação separada.

O prazo é verificado antes de publicar. Após o início do `rename`, o comando
aguarda o resultado real, inclusive após sinal cooperativo ou vencimento do
prazo. No Windows, operações de arquivo podem bloquear além do prazo; o
cancelamento de I/O é limitado e o `rename` não oferece prazo ou cancelamento
documentado no Bun. A verificação de destino existente tem uma janela de
concorrência antes do `rename`; não há garantia demonstrada de exclusividade
atômica. Interrupção forçada ou perda da resposta após a publicação pode deixar
o resultado indeterminado. Preserve diretórios existentes e resíduos de falha;
use destino novo para outra tentativa.

Este procedimento foi documentado por inspeção do código. Geração, reprodução,
sincronia, durações e licença da fonte ainda requerem comprovação na rodada
autorizada. A gravação fictícia da live é uma produção separada.

### Composição da gravação da live

A gravação usa uma tentativa própria, separada das 18 aulas. A produção e o
uso da fonte tipográfica, das vozes e dos demais recursos exigem autorização e
licenças verificadas conforme a [#154](https://github.com/ntaraujo/mind-cms/issues/154).
Para uma execução autorizada, forneça:

- O manifesto `packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json`
  e o Markdown `packages/seed/conteudo/demonstracao/gravacao-decisao.md`.
  O campo `fonte` do manifesto é relativo ao diretório do manifesto; o comando
  recebe ambos os caminhos explicitamente, compara o SHA-256 do Markdown e
  confere as falas e orientações pelas linhas de origem.
- O plano `packages/seed/conteudo/demonstracao/plano-gravacao-decisao.json`,
  com as oito orientações, as dez cenas de pausa e o destaque das perguntas
  38 e 39.
- A pasta externa dos WAVs `0001.wav` a `0043.wav` e `pausa-01.wav` a
  `pausa-10.wav`: PCM linear de 16 bits, mono, 24.000 Hz. As pausas avançam
  a cronologia sem criar cue de legenda. Suas durações previstas são metas
  editoriais; o comando usa as amostras efetivas sem bloquear por duração.
- Uma fonte tipográfica autorizada, nomes explícitos para o MP4 e o VTT e uma
  pasta de saída nova, fora do repositório e separada das entradas. A pasta-pai
  deve existir. O comando cria seu diretório temporário de tentativa nessa
  pasta-pai, no mesmo volume do destino.

Na raiz do repositório, com Bun e `ffmpeg` disponíveis, a interface é:

```powershell
bun packages/mock/scripts/gerar-gravacao.ts "packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json" "packages/seed/conteudo/demonstracao/gravacao-decisao.md" "packages/seed/conteudo/demonstracao/plano-gravacao-decisao.json" "<pasta-wav>" "<fonte.ttf>" "<nome.mp4>" "<nome.vtt>" "<pasta-saida-nova>" <prazo-ms>
```

O prazo é inteiro em milissegundos, de 1 a 2.147.483.647. O FFmpeg recebe
sinal de interrupção quando o prazo vence; o comando aguarda seu fechamento e
preserva o erro recebido. Antes de mover o par completo ao destino, verifica
o prazo novamente. Após iniciar o `rename`, aguarda o resultado real mesmo
após sinal cooperativo ou vencimento do prazo. No Windows, operações de arquivo
e `rename` podem ultrapassar o prazo, e a verificação prévia do destino possui
janela de concorrência. Interrupção forçada ou perda da resposta durante a
publicação pode deixar o resultado indeterminado.

O diretório temporário permanece após sucesso ou falha e contém PCM, fonte e
arquivos de texto intermediários. Preserve-o e trate-o conforme as licenças e
a política de retenção da produção. Uma nova tentativa exige outro destino.
O comando foi inspecionado estaticamente; reprodução, sincronia, legibilidade,
metadados e duração efetiva aguardam verificação autorizada.

## Por onde começar

| Você é | Leia, nesta ordem |
|---|---|
| Avaliador | Este README → [`docs/contexto-mind.md`](docs/contexto-mind.md) → [`docs/estado-final.md`](docs/estado-final.md) → [`docs/arquitetura.md`](docs/arquitetura.md) → [`docs/prompts.md`](docs/prompts.md) |
| Agente de IA (qualquer plataforma) | [`AGENTS.md`](AGENTS.md) inteiro → a issue que recebeu → as seções do estado final que ela cita |
| Coordenador | [`docs/orquestracao.md`](docs/orquestracao.md) → [`docs/fases.md`](docs/fases.md) → [`docs/revisao.md`](docs/revisao.md) |

## Mapa da documentação

| Documento | Conteúdo |
|---|---|
| [`docs/contexto-mind.md`](docs/contexto-mind.md) | Quem é a Mind, como ensina, e o que isso muda no produto |
| [`docs/estado-final.md`](docs/estado-final.md) | O alvo: pessoas, módulos, quem fala com quem, funcionalidades, seed |
| [`docs/modulos/`](docs/modulos/) | Um documento por módulo: responsabilidade, dados, eventos, contrato |
| [`docs/telas.md`](docs/telas.md) | Todas as telas e os módulos que as alimentam |
| [`docs/design.md`](docs/design.md) | Linguagem visual: tokens, contraste, princípios, skills de design |
| [`docs/arquitetura.md`](docs/arquitetura.md) | Princípios, contrato, eventos, isolamento, configuração em camadas |
| [`docs/stack.md`](docs/stack.md) | Cada tecnologia e o motivo; limites gratuitos |
| [`docs/conteudo.md`](docs/conteudo.md) | Catálogo fictício, vídeos, documentos do tutor, história do seed |
| [`docs/avaliacao-tutor.md`](docs/avaliacao-tutor.md) | Como a qualidade do tutor é provada |
| [`docs/fases.md`](docs/fases.md) | Fases, dependências e o que roda em paralelo |
| [`docs/paralelismo.md`](docs/paralelismo.md) | Worktrees, Postgres e node_modules compartilhados, revisão e merge delegados |
| [`docs/decisoes.md`](docs/decisoes.md) | Escolhas e alternativas descartadas |
| [`docs/proximos-passos.md`](docs/proximos-passos.md) | Fora do escopo agora |
| [`AGENTS.md`](AGENTS.md), [`docs/orquestracao.md`](docs/orquestracao.md), [`docs/revisao.md`](docs/revisao.md) | Regras e fluxo dos agentes |
| [`docs/prompts.md`](docs/prompts.md) | Prompts usados no desenvolvimento |

## O que o case pede e onde está

| Exigência do case | Onde está no estado final |
|---|---|
| Login com perfis aluno e administrador, permissão checada no servidor | Módulo Identidade e acesso; Módulo Empresas e isolamento |
| Catálogo em três jornadas (Flow, Focus, Mastery), aulas em texto ou vídeo, progresso por aula, admin cadastra cursos | Módulos Conteúdo e Progresso |
| Dashboard do admin: matrículas, taxa de conclusão, aulas com mais abandono, calculados em SQL | Módulo Métricas |
| Tutor com IA que cita a aula de origem e diz quando não sabe | Módulo Tutor |
| Bônus: trilhas personalizadas por cargo, objetivos ou histórico | Módulo Recomendação |
| Funciona no celular, dados fictícios, custo zero, segredos no servidor | Arquitetura; Seed de demonstração |
| README com stack, banco, arquitetura e prompts | Este README, [`docs/arquitetura.md`](docs/arquitetura.md), [`docs/prompts.md`](docs/prompts.md) |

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
