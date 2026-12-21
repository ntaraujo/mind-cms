# Mapa proposto de WAVs — produção #154

Fontes: roteiros e manifesto da revisão editorial aprovada em `packages/seed/conteudo/demonstracao/`. Antes da produção, identifique a revisão aprovada e confronte o SHA-256 dos bytes finais LF do Markdown com `sha256_fonte` do manifesto da mesma revisão. Registre o resultado e os hashes do manifesto e plano; divergência interrompe a produção. Leitura documental: 18 aulas, 95 slides, 43 falas de gravação e dez pausas. Os nomes abaixo são previstos; nenhum áudio foi gerado.

Para cada posição 1-based `i` em `slides` da aula, a entrada é exatamente o valor JSON decodificado de `slides[i-1].narracao`; confira que `slides[i-1].indice == i`. A saída é o par `<pasta-wav>/<slug>/<i com quatro dígitos>.wav` e `<pasta-wav>/<slug>/<i com quatro dígitos>.json`, conforme decisão #154/7918628487. Cada linha de intervalo inclui todos os índices inteiros e seus respectivos pares; cada slide corresponde a um único WAV e um JSON, inclusive quando sua narração precisar ser fragmentada internamente. WAV de pausa não recebe JSON.

| Slug / pasta                             | WAVs esperados                             | Quantidade |
| ---------------------------------------- | ------------------------------------------ | ---------: |
| `decisao-sob-pressao-01`                 | `0001.wav`–`0006.wav`                      |          6 |
| `decisao-sob-pressao-07`                 | `0001.wav`–`0006.wav`                      |          6 |
| `foco-e-atencao-no-trabalho-hibrido-01`  | `0001.wav`–`0006.wav`                      |          6 |
| `foco-e-atencao-no-trabalho-hibrido-07`  | `0001.wav`–`0006.wav`                      |          6 |
| `conversas-dificeis-01`                  | `0001.wav`–`0006.wav`                      |          6 |
| `conversas-dificeis-07`                  | `0001.wav`–`0006.wav`                      |          6 |
| `significado-no-trabalho-01`             | `0001.wav`–`0004.wav`                      |          4 |
| `significado-no-trabalho-07`             | `0001.wav`–`0005.wav`                      |          5 |
| `produtividade-sustentavel-e-burnout-01` | `0001.wav`–`0005.wav`                      |          5 |
| `produtividade-sustentavel-e-burnout-07` | `0001.wav`–`0005.wav`                      |          5 |
| `riscos-psicossociais-no-trabalho-01`    | `0001.wav`–`0005.wav`                      |          5 |
| `riscos-psicossociais-no-trabalho-07`    | `0001.wav`–`0005.wav`                      |          5 |
| `seguranca-psicologica-na-pratica-01`    | `0001.wav`–`0005.wav`                      |          5 |
| `seguranca-psicologica-na-pratica-07`    | `0001.wav`–`0005.wav`                      |          5 |
| `feedback-erro-e-aprendizagem-01`        | `0001.wav`–`0005.wav`                      |          5 |
| `feedback-erro-e-aprendizagem-07`        | `0001.wav`–`0005.wav`                      |          5 |
| `accountability-sem-medo-01`             | `0001.wav`–`0005.wav`                      |          5 |
| `accountability-sem-medo-07`             | `0001.wav`–`0005.wav`                      |          5 |
| **Subtotal aulas**                       | 95 WAVs de fala e 95 JSONs correspondentes |     **95** |

## Gravação — pasta própria

Selecione uma pasta própria aprovada, distinta das pastas das aulas. Para `i` de 1 a 43, o manifesto candidato aponta `falas[i-1].indice == i`, `falas[i-1].wav == "<i com quatro dígitos>.wav"` e o texto literal em `falas[i-1].texto`. O par previsto é `<pasta-gravacao>/0001.wav` e `0001.json` até `<pasta-gravacao>/0043.wav` e `0043.json`: **43 pares**. O JSON usa os hashes e intervalos descritos na receita. Identificadores de falante e instruções são metadados, sem prefixo de fala; nomes incluídos no próprio campo `texto` permanecem parte da fala.

| Após a fala | Pausas esperadas, sem JSON     |
| ----------: | ------------------------------ |
|           3 | `pausa-01.wav`                 |
|           8 | `pausa-02.wav`                 |
|          14 | `pausa-03.wav`                 |
|          20 | `pausa-04.wav`, `pausa-05.wav` |
|          26 | `pausa-06.wav`                 |
|          34 | `pausa-07.wav`                 |
|          41 | `pausa-08.wav`, `pausa-09.wav` |
|          43 | `pausa-10.wav`                 |

As pausas seguem as metas nominais de `plano-producao-live-154.md`: P01 a P10 têm, respectivamente, 60, 60, 120, 180, 60, 60, 120, 180, 60 e 5 segundos, totalizando 905 segundos (15 min 05 s). A 24 kHz são, respectivamente, 1.440.000, 1.440.000, 2.880.000, 4.320.000, 1.440.000, 1.440.000, 2.880.000, 4.320.000, 1.440.000 e 120.000 frames; total 21.720.000. Cada pausa é um WAV dedicado de silêncio digital PCM16 mono a 24 kHz. Na aceitação futura, compare os frames efetivos de cada arquivo com a meta e confira todas as amostras zero. A versão de entrada continua sujeita à confirmação antes da produção. Os campos visuais das cenas e as orientações permanecem fora da síntese.

## Total e aceite futuro

**95 pares de aulas + 43 pares da gravação = 138 pares de fala; com 10 WAVs de pausa, são 148 WAVs e 138 JSONs.** Antes de qualquer produção autorizada, registre o SHA-256 de cada fonte aprovada, confira slugs, ordem, índices, texto literal de cada fala, nomes, metas e conjunto de saídas. Os arquivos de trechos são listas JSON de strings literais. Verifique o silêncio digital integral das pausas, os limites dos cues entre palavras e grafemas, o aceite pelo segmentador `Intl.Segmenter` dos geradores da revisão efetiva e o silêncio digital de eventuais lacunas entre cues. A conversão para milissegundos usa a posição absoluta, inclusive pausas, e exige cues positivos e sem sobreposição; consulte a fórmula e os demais critérios em `RECEITA.md`. Qualquer divergência bloqueia o lote. As fontes e este mapa não constituem aprovação de instalação, síntese, audição ou publicação.
