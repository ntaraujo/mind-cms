# Produção de mídia

O [manifesto de demonstração](../packages/seed/midias-demonstracao.json) relaciona os vídeos e as legendas já [versionados](../packages/ui/public/midia/), incluindo a gravação silenciosa da live. Para usar esses arquivos consulte a [carga da demonstração](carga-demonstracao.md). Este guia descreve a produção de um novo lote narrado.

## Geração das aulas em vídeo

O mock atual usa os 18 pares silenciosos MP4/VTT versionados em
`packages/ui/public/midia` pela [#178](https://github.com/ntaraujo/mind-cms/pull/178).
Eles foram gerados com DejaVu Sans Bold; o catálogo atual informa sete segundos
por frase do roteiro usado nesses arquivos.

A produção narrada depende de autorização para fontes,
ferramentas e execução, conforme a [#154](https://github.com/ntaraujo/mind-cms/issues/154).
O lote narrado é preparado em destino novo fora do repositório, separado dos
pares atuais. Use uma fonte com licença e autorização de uso e distribuição
verificadas; Arial Regular local é uma candidata cuja autorização ainda precisa
de comprovação.

Com Bun, as dependências do workspace e `ffmpeg` disponível no PATH, prepare:

- O roteiro `packages/seed/conteudo/demonstracao/roteiros-aulas.json` com as 18
  aulas do catálogo e seus 95 slides previstos para esta produção. Cada entrada
  contém `slug` e `slides`; cada slide tem
  `indice` inteiro sequencial começando em 1, `titulo`, `visual` e `narracao`
  preenchidos. O gerador valida os 18 slugs e os slides, mas não exige o total
  de 95. O campo `visual` orienta a arte e não é exibido literalmente.
- Um manifesto visual JSON externo com uma entrada por slide, contendo `slug`,
  `indice`, `visual` idêntico ao roteiro e `sha256` dos bytes do PNG em
  hexadecimal minúsculo. A cobertura, o texto e o hash são conferidos; a
  fidelidade da arte à orientação depende de revisão humana.
- Uma arte PNG estática de 480 × 380 pixels por slide, produzida e autorizada
  pelo responsável visual, em
  `<pasta-artes>/<slug>/<indice-com-quatro-dígitos>.png`. O arquivo é exibido
  a partir de x=704, y=160 no quadro 1280 × 720. O título é quebrado por
  palavras em linhas de até 18 caracteres e desenhado em plano separado de
  640 × 360 com margem, depois reduzido proporcionalmente para 560 × 315 em
  x=96, y=200. Palavras maiores permanecem inteiras. O rótulo permanece no
  topo. As medidas dos 95 títulos com Arial Regular orientaram essa escolha;
  outras fontes e textos exigem nova avaliação. A renderização do FFmpeg e a
  legibilidade final exigem revisão com a fonte aprovada.
- Um WAV por slide em `<pasta-wav>/<slug>/<indice-com-quatro-dígitos>.wav`,
  por exemplo `0001.wav`. Cada arquivo deve conter PCM linear de 16 bits,
  mono, 24.000 Hz, com amostras não vazias. A narração do JSON fornece o texto
  da legenda; áudio e texto devem corresponder. Cada WAV falado requer, ao
  lado, um JSON de marcas com o mesmo nome-base, por exemplo `0001.json`.
- Um destino novo fora do repositório, com pasta-pai existente e gravável.
  Cada tentativa cria nessa pasta-pai um diretório temporário exclusivo, no
  mesmo volume do destino, e preserva seus arquivos.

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

Formato do manifesto visual, com uma entrada para cada slide do roteiro:

```json
[
  {
    "slug": "<slug-da-aula>",
    "indice": 1,
    "visual": "<descrição visual idêntica à do roteiro>",
    "sha256": "<sha256-do-png-em-hexadecimal-minúsculo>"
  }
]
```

Execute a partir da raiz do repositório, substituindo os argumentos pelos
caminhos autorizados e pelo prazo inteiro do lote em milissegundos, de 1 a
2.147.483.647:

```powershell
bun packages/mock/scripts/gerar-videos.ts "<fonte.ttf>" "<pasta-wav>" "packages/seed/conteudo/demonstracao/roteiros-aulas.json" "<manifesto-visual.json>" "<pasta-artes>" "<pasta-saida-nova>" <prazo-lote-ms>
```

O processo prepara os pares `<slug>.mp4` e `<slug>.vtt` numa pasta de lote;
fonte, cópias das artes e arquivos de trabalho ficam em pasta separada dentro
do temporário. Esses arquivos temporários permanecem após sucesso ou falha e
não são redistribuídos.
Ao fim, move o lote completo para o destino. Após a produção e as verificações
autorizadas, a integração da [#26](https://github.com/ntaraujo/mind-cms/issues/26)
deve coordenar a ativação dos arquivos finais, do mapa público e das durações
medidas correspondentes no seed e no mock. Até essa ativação, os pares
silenciosos e as durações atuais permanecem associados. A gravação da live
segue uma produção separada, com seu próprio par e metadados.

### Marcas das falas para legendas

Cada WAV falado das aulas e da gravação tem um JSON correspondente:

```json
{
  "sha256Wav": "<sha256-dos-bytes-do-wav>",
  "sha256Texto": "<sha256-do-texto-literal-em-utf8>",
  "trechos": [
    {
      "inicioTexto": 0,
      "fimTexto": 20,
      "inicioAmostra": 0,
      "fimAmostra": 48000
    }
  ]
}
```

Os valores numéricos são ilustrativos. Os hashes usam hexadecimal minúsculo;
o texto é a narração literal do slide ou a fala literal do manifesto, sem o
nome do falante. Os offsets de texto contam unidades UTF-16; os de áudio contam
amostras mono de 24.000 Hz relativas ao início do WAV. Cada intervalo é
semiaberto: inclui o início e exclui o fim. Os trechos devem ser ordenados,
cobrir integralmente o texto sem lacunas, respeitar fronteiras de grafemas e
palavras em português e manter compostos ligados por hífen ou apóstrofo.
Os intervalos de áudio devem ser positivos, sem sobreposição e dentro do WAV.
Lacunas antes, entre ou após os cues precisam conter exclusivamente amostras
PCM16 de valor zero; pausas dedicadas também devem ser silêncio digital. Cada
trecho precisa ser compatível com um cue WebVTT; após conversão para
milissegundos, cues devem ter duração positiva e permanecer ordenados.

As marcas devem vir da produção do áudio: por exemplo, registrar a contagem
efetiva de amostras de cada trecho sintetizado ao concatená-los. A contagem de
caracteres não determina o tempo. A gravação acrescenta o falante aos cues;
pausas avançam a cronologia sem cue e não exigem JSON. Slides e cenas continuam
usando os limites do WAV inteiro. O texto canônico permanece no roteiro ou
manifesto; os offsets identificam seus trechos literais.

O vínculo por hash e a validação dos limites não comprovam a correspondência
acústica, a leitura confortável ou a sincronia final. Exigem conferência
auditiva e visual na produção autorizada. O Kokoro PT-BR consultado não
documenta marcas por palavra equivalentes às disponíveis para inglês.
As fronteiras linguísticas usam `Intl.Segmenter` do runtime; sua segmentação
depende da versão de Unicode/ICU. Silêncio digital difere de silêncio
perceptivo e exige amostras exatamente iguais a zero. A serialização WebVTT
arredonda os limites absolutos para milissegundos, com diferença de até meio
milissegundo em cada limite.

Se o prazo vencer durante o FFmpeg, a tentativa registra falha de prazo,
solicita o cancelamento e impede a publicação. Os eventos de erro e fechamento
posteriores continuam observados enquanto o processo permanecer ativo; o
encerramento do FFmpeg só é confirmado por `close`. Operações bloqueadas do
sistema ou do event loop podem atrasar a resposta ao prazo. Os diagnósticos
informam etapa e códigos reconhecidos do erro e de sua causa disponível, sem
reproduzir o stderr do FFmpeg; códigos fora da lista são identificados como não
reconhecidos. Em saída não zero do FFmpeg, ficam disponíveis a etapa, o código
de saída e o sinal.

O prazo é verificado antes de publicar. Após o início do `rename`, o comando
aguarda o resultado real, inclusive após sinal cooperativo ou vencimento do
prazo. No Windows, operações de arquivo podem bloquear além do prazo; o
cancelamento de I/O é limitado e o `rename` não oferece prazo ou cancelamento
documentado no Bun. A verificação de destino existente tem uma janela de
concorrência antes do `rename`; não há garantia demonstrada de exclusividade
atômica. Interrupção forçada ou perda da resposta após a publicação pode deixar
o resultado indeterminado. Preserve diretórios existentes e resíduos de falha;
use destino novo para outra tentativa.

Confira geração, reprodução, sincronia, duração e licença da fonte em cada lote.
Consulte o [gerador das aulas](../packages/mock/scripts/gerar-videos.ts)
e a [cronologia das falas](../packages/mock/scripts/cronologia-narracao.ts).

## Composição da gravação da live

A gravação usa uma tentativa própria, separada das 18 aulas. A produção e o
uso da fonte tipográfica, das vozes e dos demais recursos exigem autorização e
licenças verificadas conforme a [#154](https://github.com/ntaraujo/mind-cms/issues/154).
Para uma execução autorizada, forneça:

- O manifesto `packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json`
  e o Markdown `packages/seed/conteudo/demonstracao/gravacao-decisao.md`. O
  comando compara o SHA-256 do Markdown com o manifesto e confere as falas e
  orientações pelas linhas de origem.
- O plano `packages/seed/conteudo/demonstracao/plano-gravacao-decisao.json`,
  com as oito orientações, as dez cenas de pausa e o destaque das perguntas
  38 e 39.
- A pasta externa dos WAVs `0001.wav` a `0043.wav` e `pausa-01.wav` a
  `pausa-10.wav`: PCM linear de 16 bits, mono, 24.000 Hz. As pausas avançam
  a cronologia sem criar cue de legenda. Suas durações previstas são metas
  editoriais; o comando usa as amostras efetivas sem bloquear por duração.
  Os WAVs falados requerem os JSONs de marcas de mesmo nome-base descritos
  acima; os WAVs de pausa dispensam JSON.
- Uma fonte tipográfica autorizada, nomes explícitos para o MP4 e o VTT e uma
  pasta de saída nova, fora do repositório e separada das entradas. A pasta-pai
  deve existir. O comando cria seu diretório temporário de tentativa nessa
  pasta-pai, no mesmo volume do destino.

Na raiz do repositório, com Bun e `ffmpeg` disponíveis, a interface é:

```powershell
bun packages/mock/scripts/gerar-gravacao.ts "packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json" "packages/seed/conteudo/demonstracao/gravacao-decisao.md" "packages/seed/conteudo/demonstracao/plano-gravacao-decisao.json" "<pasta-wav>" "<fonte.ttf>" "<nome.mp4>" "<nome.vtt>" "<pasta-saida-nova>" <prazo-ms>
```

O prazo é inteiro em milissegundos, de 1 a 2.147.483.647. O vencimento durante
o FFmpeg registra falha e solicita cancelamento, impedindo a publicação. Os
eventos posteriores permanecem observados enquanto o processo estiver ativo;
o encerramento do FFmpeg só é confirmado por `close`. Antes de mover o par
completo ao destino, o comando verifica
o prazo novamente. Após iniciar o `rename`, aguarda o resultado real mesmo
após sinal cooperativo ou vencimento do prazo. No Windows, operações de arquivo
e `rename` podem ultrapassar o prazo, e a verificação prévia do destino possui
janela de concorrência. Interrupção forçada ou perda da resposta durante a
publicação pode deixar o resultado indeterminado.

O diretório temporário permanece após sucesso ou falha e contém PCM, fonte e
arquivos de texto intermediários. Preserve-o e trate-o conforme as licenças e
a política de retenção da produção. Uma nova tentativa exige outro destino.
Após executar o [gerador da gravação](../packages/mock/scripts/gerar-gravacao.ts),
confira reprodução, sincronia, legibilidade, metadados e duração efetiva.
