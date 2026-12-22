# Conteúdo de demonstração no ambiente hospedado

Passo da ordem de deploy (`docs/deploy.md`) que fica **depois do deploy** e **antes da
carga da demonstração** (`bun run db:remoto:carregar-demonstracao`). Ele põe no R2 os
vídeos e as legendas que a carga confere, e explica o que a carga grava e indexa.
Escrito em 21/12/2026. Na ordem de `docs/deploy.md`, é o item 4 do passo 6.

**Regras fixas:** segredos só em variáveis de ambiente, nunca em arquivo versionado,
log ou mensagem. Não rode nada contra o Neon além do que está aqui e em
`docs/deploy.md`. Não insira dado à mão no banco nem no R2.

## 1. O que entra

Todo o conteúdo já está versionado em `packages/seed` e `packages/ui/public/midia`.

| Parte | Onde | Tamanho |
|---|---|---|
| 3 jornadas (Flow, Focus, Mastery) e 9 cursos | `packages/seed/conteudo/jornadas.md`, `cursos/` | 9 cursos de 8 aulas |
| 72 aulas em blocos (texto, reflexão, fontes) | `packages/seed/conteudo/aulas/` | cerca de 210 mil caracteres |
| 18 dessas aulas têm vídeo, com legenda WebVTT | `packages/ui/public/midia/<slug>.mp4` e `.vtt` | 6,9 MB, 70 a 112 s cada, sem áudio |
| 4 documentos de apoio (FAQ, glossário, política de privacidade em linguagem simples, protocolo de crise) | `packages/seed/conteudo/documentos/` | cerca de 36 mil caracteres |
| Gravação da live passada "Decidir com informação incompleta" | `packages/ui/public/midia/gravacao-decidir-com-informacao-incompleta.mp4` e `.vtt` | 1,2 MB, 20 min 47 s, sem áudio, 43 falas na legenda |
| História fictícia: empresas Lumen e Ponte, participantes, agenda, progresso, bem-estar, regras de recomendação | `packages/seed/conteudo/demonstracao/`, `bem-estar/` | — |
| Manifesto das mídias (`MIND_DEMO_MIDIAS`) | `packages/seed/midias-demonstracao.json` | 38 arquivos |

A carga monta a partir disso 9 cursos, 76 aulas publicadas (as 72, três aulas dos
encontros ao vivo e a gravação da live como aula) e os 4 documentos. Todas as aulas e
documentos viram fontes do Tutor; as aulas com vídeo entram pela legenda.

### Os roteiros narrados (cerca de 60 mil caracteres)

O "conteúdo preparado de uns 60 mil caracteres" são os roteiros da produção narrada
(#154), já na `main` desde `45b0acf`:

- `packages/seed/conteudo/demonstracao/roteiros-aulas.json`: 95 narrações para as 18
  aulas em vídeo (50.651 caracteres);
- `packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json`: 43 falas da live
  (18.410 caracteres), com a fonte em `gravacao-decisao.md` e o plano visual em
  `plano-gravacao-decisao.json`.

Total de 69.061 caracteres. Eles são o texto a ser **narrado por voz sintética**, o que
depende de autorização, licença e custo próprios (#154) e não foi feito. Por isso os
vídeos das aulas e a gravação seguem **silenciosos**, com o texto nas legendas. As falas
da live já servem de legenda da gravação (ver seção 5). Os roteiros das aulas não entram
na carga: a carga usa o texto das aulas e as legendas.

### Pode publicar?

Sim. Tudo é original e fictício: pessoas e empresas inventadas, e-mails em
`lumen.example` e `ponte.example`, links da agenda em `mind.example`. As aulas citam
autores e estudos publicados (Kahneman, Klein, Edmondson e outros) com referência, e o
protocolo de crise aponta o CVV, que é serviço público. Uma busca em `packages/seed` e em
`packages/ui/public/midia` não achou menção à RD Medicina, ao Aulas IA, ao PDF do case,
nem CPF, telefone ou e-mail real.

## 2. Variáveis (só os nomes)

| Nome | Para quê |
|---|---|
| `MIDIA_UPLOAD` | JSON de acesso de escrita ao bucket R2 do deploy: `endpoint` (`https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com`), `bucketName`, `region` = `auto`, `accessKeyId`, `secretAccessKey` |
| `MIND_DEMO_MIDIAS` | O conteúdo de `packages/seed/midias-demonstracao.json` |

Para `MIDIA_UPLOAD`: no painel da Cloudflare, em **R2**, o bucket criado pelo deploy tem
nome começando com `mind-cms-midia`; use esse nome em `bucketName`. Em **R2 → Manage API
tokens**, crie um token com **Object Read & Write** só para esse bucket; ele mostra o
`accessKeyId` e o `secretAccessKey`. A mesma variável serve à carga do passo 4.

`MIND_DEMO_MIDIAS` a partir do arquivo:

```sh
export MIND_DEMO_MIDIAS="$(cat packages/seed/midias-demonstracao.json)"
```

```powershell
$env:MIND_DEMO_MIDIAS = Get-Content -Raw packages/seed/midias-demonstracao.json
```

## 3. Enviar as mídias ao R2

```sh
bun run midia:remoto:enviar-demonstracao
```

Envia os 38 arquivos do manifesto (18 vídeos de aula, 18 legendas, a gravação e a
legenda dela), lidos de `packages/ui/public/midia`, para as chaves
`midia/catalogo/a-<id>/n-<nome>` com `Content-Type` `video/mp4` ou `text/vtt`, que é
onde a carga procura. Repetir sobrescreve os mesmos objetos. Uma falha para no arquivo
que falhou e mostra o nome e a causa; corrija a causa e rode de novo.

**Custo:** cerca de 8 MB e 38 gravações, dentro da cota gratuita do R2.

## 4. Carga e índice do Tutor

Com as mídias no R2, a carga da demonstração (passo de `docs/deploy.md`) grava contas,
empresas, catálogo, agenda, progresso e bem-estar, confere cada mídia no R2 e **indexa
as fontes do Tutor**:

```sh
bun run db:remoto:carregar-demonstracao
```

A indexação gera os embeddings com `@cf/baai/bge-m3` pelo Workers AI, usando
`MIND_CARGA_IA_CONTA` e `MIND_CARGA_IA_CHAVE`. **É uma chamada de modelo paga por uso:
só rode com o ok do Nathan.** Ordem de grandeza: cerca de 300 mil caracteres de aulas,
documentos e legendas, uns 100 mil tokens, que dão uns 110 neurons. O Workers AI dá
10.000 neurons grátis por dia; fora disso o `bge-m3` custa US$ 0,012 por milhão de
tokens ([preços](https://developers.cloudflare.com/workers-ai/platform/pricing/)).

Se a carga falhar em "mídia ... nome ausente" ou numa inspeção do R2, o passo 3 não
terminou ou o manifesto é outro. Se falhar no meio, siga `docs/deploy.md`: recrie o
banco, aplique as migrations e repita.

## 5. Como a gravação silenciosa foi feita

Mesma linha dos vídeos das aulas: fundo `#13131a`, DejaVu Sans Bold, 1280×720, 5 quadros
por segundo, H.264. A legenda tem uma deixa por fala, no formato `Falante: texto`, com
`max(4, ceil(caracteres / 15))` segundos cada, e a duração do vídeo é a soma (1.247 s,
o `duracaoSegundos` do manifesto). Para refazer, gere a legenda a partir de
`gravacao-decisao-falas.json` com essa regra e o vídeo com:

```sh
ffmpeg -f lavfi -i "color=c=0x13131a:s=1280x720:d=1247:r=5" \
  -vf "drawbox=x=96:y=600:w=1088:h=6:color=0xff7a59:t=fill,drawtext=fontfile=DejaVuSans-Bold.ttf:textfile=rotulo.txt:fontcolor=0xff7a59:fontsize=24:x=96:y=96,drawtext=fontfile=DejaVuSans-Bold.ttf:textfile=texto.txt:fontcolor=0xffffff:fontsize=42:line_spacing=14:x=96:y=150+(430-text_h)/2" \
  -c:v libx264 -preset veryslow -tune stillimage -pix_fmt yuv420p -movflags +faststart \
  gravacao-decidir-com-informacao-incompleta.mp4
```

`rotulo.txt` traz `LIVE  ·  DECIDIR COM INFORMAÇÃO INCOMPLETA` e `texto.txt` traz
"Gravação da live, em versão / silenciosa de demonstração. / Acompanhe a conversa pelas
legendas." em três linhas. Quando a versão narrada (#154) existir, ela troca este par e
o `duracaoSegundos` do manifesto.

## 6. Conferência

1. Entre como aluno, abra uma aula em vídeo (por exemplo, Decisão sob pressão, aula 1) e
   confira que o vídeo toca com legenda.
2. Na agenda, abra a live passada e confira a gravação.
3. No Tutor, pergunte sobre uma aula e confira a resposta com fonte clicável; pergunte
   algo fora do conteúdo e confira a recusa.
