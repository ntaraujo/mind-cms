# Kokoro-82M v1.0: narração PT-BR em Windows CPU

Receita preparada em 21/12/2026. A execução, a instalação e a audição aguardam autorização. Os comandos abaixo são instruções para uma etapa posterior; ainda não foram executados ou validados neste computador.

## Pré-requisitos e autorizações

- Windows x64, Python 3.12 x64, espaço para PyTorch, dependências e pesos; os pesos originais ocupam aproximadamente 327 MB. Nesta máquina o launcher encontrou Python 3.12; arquitetura, espaço e dependências ainda precisam ser confirmados.
- Autorização para instalar os pacotes Python num ambiente virtual e para baixar pesos públicos do Hugging Face, além de acesso aos repositórios oficiais. A inferência posterior é local, sem cobrança de API; há custos próprios de máquina e energia.
- Autorização para instalar o eSpeak NG pelo MSI oficial. Se o instalador solicitar elevação, é necessária confirmação humana na janela de elevação. Preserve o instalador oficial e suas opções.
- Utilize os roteiros, manifesto, Markdown e plano da revisão editorial aprovada em `packages/seed/conteudo/demonstracao/`. Antes de produzir, identifique a revisão aprovada e confronte o SHA-256 dos bytes finais LF do Markdown com `sha256_fonte` do manifesto da mesma revisão. Registre o resultado, confirme versões e hashes do manifesto e plano e confira falas e orientações contra a fonte; divergência interrompe a produção. Aprovação editorial é distinta de autorização para instalar, preparar trechos, produzir e ouvir WAVs.
- A saída em `%TEMP%` é transitória. Antes da produção, defina e autorize o destino durável dos WAVs e a retenção dos dados.

## Runtime fonético

O [guia do Kokoro 0.9.4](https://pypi.org/project/kokoro/0.9.4/) lista eSpeak NG como dependência separada e aponta o MSI oficial para Windows. O [catálogo das vozes](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) associa PT-BR a `lang_code='p'` e eSpeak NG `pt-br`. O pacote Kokoro traz Misaki como dependência, mas a documentação consultada não comprova que ele inclua o runtime nativo Windows do eSpeak NG. O comando `espeak-ng` não apareceu no PATH nesta máquina; isso não prova ausência em outros diretórios.

O [guia oficial do eSpeak NG](https://github.com/espeak-ng/espeak-ng/blob/master/docs/guide.md#windows) manda executar o MSI oficial. Para fixar uma versão, a [release 1.52.0](https://github.com/espeak-ng/espeak-ng/releases/tag/1.52.0) publica [`espeak-ng.msi`](https://github.com/espeak-ng/espeak-ng/releases/download/1.52.0/espeak-ng.msi). A disponibilidade do arquivo foi verificada na página oficial; instalação e carregamento da DLL permanecem pendentes. As licenças do eSpeak NG e das demais dependências devem ser revisadas conforme a distribuição efetiva; o eSpeak NG é GPL-3.0-or-later segundo seu repositório.

## Instalação após autorização

1. Execute o MSI 1.52.0 oficial acima pelo fluxo normal, atendendo à confirmação de administrador quando solicitada. Reinicie o PowerShell para carregar o ambiente atualizado.
2. No PowerShell, execute:

```powershell
Set-Location "$env:TEMP\opencode\mind-narracao-kokoro"
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install "kokoro==0.9.4" soundfile
.\.venv\Scripts\python.exe -m pip freeze > requirements-resolvidos.txt
```

O comando fixa Kokoro 0.9.4; as dependências transitivas são resolvidas no momento da instalação. `requirements-resolvidos.txt` registra as versões efetivamente escolhidas para recriação posterior com `python -m pip install -r requirements-resolvidos.txt`. Até essa resolução e validação, **a receita não constitui um lock completo nem garante reprodução binária**. Arquive também versão do Python, arquitetura, MSI e seu hash, sistema e arquivo de versões. A mesma entrada, modelo e versões podem apresentar diferenças numéricas em CPUs ou versões de biblioteca distintas.

## Pesos fixos e CPU

A revisão oficial fixa do modelo é `f3ff3571791e39611d31c381e3a41a3af07b4987`; inclui `config.json`, `kokoro-v1_0.pth` e `voices/pf_dora.pt`. SHA-256 oficial dos [pesos](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/kokoro-v1_0.pth): `496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4`; SHA-256 oficial da [voz](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/voices/pf_dora.pt): `07e4ff987c5d5a8c3995efd15cc4f0db7c4c15e881b198d8ab7f67ecf51f5eb7`. A página consultada de `config.json` não publicou SHA-256; registre seu hash após obtenção autorizada, sem tratá-lo como verificado contra referência independente. Confira integralmente os hashes disponíveis antes da produção.

A primeira execução do trecho abaixo exige acesso para baixar esses três arquivos públicos. Depois, o cache local pode ser reutilizado com `HF_HUB_OFFLINE=1`. Evite qualquer publicação ou redistribuição dos pesos e da voz.

Conforme a decisão #154/7918628487 informada pelo coordenador, cada fala tem um par `<índice-4-dígitos>.wav` e `<índice-4-dígitos>.json`. As aulas usam `<pasta-wav>/<slug>/`; a gravação usa pasta própria autorizada para evitar colisão com os índices das aulas. O mapa previsto contém 95 pares de aulas, 43 pares de gravação e dez WAVs de pausa sem JSON: 138 pares de fala e 148 WAVs no total.

Crie `narrar.py` no diretório desta receita com o conteúdo abaixo. Cada invocação recebe modalidade explícita `aula` ou `gravacao`, fonte JSON da versão aprovada, identificador da aula ou gravação, índice 1-based, arquivo UTF-8 contendo lista JSON de strings de trechos e raiz da tentativa. O nome do WAV e do JSON é derivado do índice com quatro dígitos; aula usa `<raiz>/<slug>/<índice>.wav` e gravação usa `<raiz>/<índice>.wav`. Prepare essas pastas em tentativas isoladas distintas, conforme `MAPA-WAVS.md`. O identificador da gravação é operacional, escolhido para seu diretório próprio, e não é nome de falante.

O arquivo de entrada é uma lista JSON de strings literais contendo trechos semânticos curtos e ordenados da `narracao` literal do slide ou de `falas[indice-1].texto` da gravação. Escolha limites entre palavras e entre grafemas completos, respeitando sinais de pontuação, caracteres combinantes, sequências de grafemas, espaços e eventuais quebras de linha literais; jamais divida uma palavra ou um grafema. A concatenação exata dos valores decodificados, sem inserir nem remover caracteres, precisa ser idêntica ao valor decodificado da fonte. Campos `falante`, `papel`, rótulos, marcadores, tempos, orientações e texto visual não entram na síntese nem em `sha256Texto`. Nomes que integrem o campo `texto` fazem parte da fala literal. Os personagens são fictícios: não atribua a eles vozes de pessoas reais, nem apresente `pf_dora` como voz de uma pessoa específica. A escolha de uma ou mais vozes sintéticas para os personagens depende de decisão editorial autorizada; `pf_dora` é apenas a candidata já identificada, sem mapeamento de personagens aprovado.

Cada trecho é fonemizado uma vez e os mesmos fonemas verificados são passados diretamente a `generate_from_tokens`. A implementação oficial de [18/03/2025](https://github.com/hexgrad/kokoro/blob/e43d62643e8b314018193eda9c0e49ba3c3d23f3/kokoro/pipeline.py) rejeita nessa interface strings acima de 510 caracteres fonéticos; a [configuração do modelo](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/config.json) estabelece 512 posições, e o [modelo](https://github.com/hexgrad/kokoro/blob/e43d62643e8b314018193eda9c0e49ba3c3d23f3/kokoro/model.py) reserva duas posições especiais. Esse limite é de caracteres da string fonética, não de caracteres do roteiro. A correspondência exata do código publicado no PyPI 0.9.4 com essa revisão ainda requer confirmação antes do uso.

Cada trecho deve produzir exatamente um bloco mono não vazio; zero, múltiplos blocos ou erro invalidam a tentativa. Esse requisito preserva a correspondência entre intervalo textual e bloco real, sem inventar subdivisões internas. Os blocos são concatenados sem silêncio em **um único WAV por fala**. Confira auditivamente as junções. O modelo e a voz usam arquivos da revisão indicada e o modelo é colocado explicitamente na CPU. A compatibilidade prática Windows/CPU permanece pendente.

### Contrato do JSON lateral

O JSON contém `sha256Wav`, hexadecimal SHA-256 dos bytes do arquivo WAV completo e fechado; `sha256Texto`, SHA-256 dos bytes UTF-8 do valor literal decodificado do campo de fala (`narracao` ou `texto`), sem rótulo de falante, prefixo, BOM, normalização, delimitador ou newline acrescentado; e `trechos`, lista ordenada de objetos com `inicioTexto`, `fimTexto`, `inicioAmostra` e `fimAmostra`. Os quatro são inteiros não negativos, intervalos semiabertos `[início, fim)`, relativos ao início da fala e ao início do WAV, respectivamente.

Os offsets de texto são unidades de código UTF-16, não índices Python nem bytes UTF-8. Para um limite Python `p`, converta pelo comprimento em bytes do prefixo `texto[:p].encode("utf-16-le")` dividido por 2; `utf-16-le` não inclui BOM. Uma letra fora do BMP ocupa duas unidades. Cada trecho deve ser uma fatia contígua do texto original: sinais, acentos, aspas e espaços de fronteira pertencem exatamente ao trecho em que estão na fonte; preserve os caracteres nas strings JSON. A igualdade de concatenação é conferida antes da síntese. Um intervalo textual de bloco contém pontuação e espaços mesmo quando não são pronunciados separadamente.

Cada intervalo de amostras vem da contagem real do bloco produzido: `inicioAmostra` é a soma dos comprimentos anteriores e `fimAmostra` acrescenta o comprimento do bloco atual. Em mono, um frame corresponde a uma amostra; a gravação PCM 16-bit mantém o número de frames. Nunca distribua duração por quantidade de caracteres. Esses intervalos identificam blocos completos; limites de palavras ou sons dentro de um bloco permanecem desconhecidos.

### Cues e silêncio entre eles

Os cues de fala devem respeitar os limites dos blocos reais e as fronteiras textuais entre palavras e grafemas completos. Nenhuma marca de início ou fim de cue pode cair dentro de palavra ou grafema; também é necessário assegurar que a fronteira acústica não corte uma palavra pronunciada. Quando houver intervalo de amostras de fala entre o fim de um cue e o início do próximo, **cada amostra PCM16 desse intervalo deve ser exatamente zero**, silêncio digital. Intervalos adjacentes têm separação de zero amostras. Qualquer fala, respiração, ruído ou outra amostra não zero no intervalo exige ajustar os limites com base nos blocos e na audição ou refazer a tentativa; jamais omita áudio para satisfazer a regra. Os intervalos não podem ser inferidos pela quantidade de caracteres.

O exemplo candidato abaixo concatena blocos contíguos e, portanto, seus limites registrados não criam lacunas entre blocos. A igualdade textual e a contagem de amostras do exemplo **não verificam** fronteiras de palavras, segmentação Unicode por grafema, integridade acústica ou silêncio de eventuais lacunas criadas posteriormente pela composição. A aceitação depende dessas verificações na etapa autorizada; o alinhamento interno por palavra permanece desconhecido.

### Aceite pelo segmentador dos geradores

A leitura estática de `packages/mock/scripts/cronologia-narracao.ts` mostra `Intl.Segmenter("pt-BR")` nas granularidades `grapheme` e `word`. Cada início e fim textual deve ser fronteira de grafema; cada fim deve ser fronteira de palavra. A checagem adicional do gerador protege palavras unidas por hífen ou apóstrofo; cada trecho precisa ter conteúdo após `trim`, cobrir o texto sem lacunas e obedecer às restrições de newline para WebVTT. A preparação deve usar limites aceitos pela mesma revisão do gerador responsável pela composição; confirme a revisão efetiva antes de produzir. O exemplo Python não implementa `Intl.Segmenter`, portanto o aceite fica pendente de verificação pelo gerador autorizado.

O gerador calcula limites de cue em milissegundos a partir de **amostras absolutas** da linha de tempo, incluindo pausas: `floor((amostraAbsoluta * 1000 + 12000) / 24000)`. Para cada cue, o início convertido precisa ser menor que o fim convertido e não pode anteceder o fim convertido do cue anterior. A quantização deve preservar o áudio de fala entre os limites apresentados; se arredondamento ou segmentação cortar fala ou criar cue de duração zero, a tentativa falha e os limites precisam ser refeitos a partir dos blocos reais. O gerador também exige duração distinta em milissegundos e em quadros para cada segmento. Essas condições dependem da posição acumulada no lote, não apenas do WAV isolado.

```python
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from huggingface_hub import hf_hub_download
from kokoro import KModel, KPipeline

repo = "hexgrad/Kokoro-82M"
revision = "f3ff3571791e39611d31c381e3a41a3af07b4987"
modalidade = sys.argv[1]
fonte = Path(sys.argv[2])
identificador = sys.argv[3]
indice = int(sys.argv[4])
entrada = Path(sys.argv[5])
raiz = Path(sys.argv[6])
roteiros = json.loads(fonte.read_text(encoding="utf-8"))
if modalidade == "aula":
    aulas = [aula for aula in roteiros if aula["slug"] == identificador]
    if len(aulas) != 1:
        raise ValueError("Slug ausente ou duplicado.")
    slides = aulas[0]["slides"]
    if indice < 1 or indice > len(slides) or slides[indice - 1]["indice"] != indice:
        raise ValueError("Índice diverge da posição do slide.")
    texto = slides[indice - 1]["narracao"]
elif modalidade == "gravacao":
    falas = roteiros["falas"]
    if indice < 1 or indice > len(falas) or falas[indice - 1]["indice"] != indice:
        raise ValueError("Índice diverge da posição da fala.")
    if falas[indice - 1]["wav"] != f"{indice:04d}.wav":
        raise ValueError("Nome WAV diverge do manifesto da gravação.")
    texto = falas[indice - 1]["texto"]
else:
    raise ValueError("Modalidade deve ser aula ou gravacao.")
diretorio = raiz / identificador if modalidade == "aula" else raiz
saida = diretorio / f"{indice:04d}.wav"
lateral = diretorio / f"{indice:04d}.json"
if saida.exists() or lateral.exists():
    raise FileExistsError("WAV ou JSON candidato já existe.")
trechos = json.loads(entrada.read_text(encoding="utf-8"))
if not isinstance(trechos, list) or not trechos or any(not isinstance(trecho, str) or not trecho.strip() for trecho in trechos):
    raise ValueError("Informe uma lista JSON de strings de trechos não vazios.")
if "".join(trechos) != texto:
    raise ValueError("Trechos divergem da narração literal do slide.")

config = hf_hub_download(repo_id=repo, filename="config.json", revision=revision)
pesos = hf_hub_download(repo_id=repo, filename="kokoro-v1_0.pth", revision=revision)
voz = hf_hub_download(repo_id=repo, filename="voices/pf_dora.pt", revision=revision)
for caminho in (config, pesos, voz):
    digest = hashlib.file_digest(open(caminho, "rb"), "sha256").hexdigest()
    print(Path(caminho).name, digest)
    if Path(caminho).name == "kokoro-v1_0.pth" and digest != "496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4":
        raise ValueError("Hash inesperado dos pesos.")
    if Path(caminho).name == "pf_dora.pt" and digest != "07e4ff987c5d5a8c3995efd15cc4f0db7c4c15e881b198d8ab7f67ecf51f5eb7":
        raise ValueError("Hash inesperado da voz.")

modelo = KModel(repo_id=repo, config=config, model=pesos).to("cpu").eval()
pipeline = KPipeline(lang_code="p", repo_id=repo, model=modelo)
partes = []
intervalos = []
posicao_python = 0
posicao_amostra = 0
for numero, trecho in enumerate(trechos, 1):
    fonemas, _ = pipeline.g2p(trecho)
    if not fonemas or len(fonemas) > 510:
        raise ValueError(f"Trecho {numero}: fonemas vazios ou acima de 510.")
    resultados = list(pipeline.generate_from_tokens(fonemas, voice=voz, speed=1))
    if len(resultados) != 1:
        raise ValueError(f"Trecho {numero}: esperado exatamente um bloco.")
    audio = resultados[0].audio
    if audio is None or audio.ndim != 1 or audio.numel() == 0:
        raise ValueError(f"Trecho {numero}: bloco mono ausente ou vazio.")
    fim_python = posicao_python + len(trecho)
    fim_amostra = posicao_amostra + audio.numel()
    intervalos.append({
        "inicioTexto": len(texto[:posicao_python].encode("utf-16-le")) // 2,
        "fimTexto": len(texto[:fim_python].encode("utf-16-le")) // 2,
        "inicioAmostra": posicao_amostra,
        "fimAmostra": fim_amostra,
    })
    partes.append(audio.numpy())
    posicao_python = fim_python
    posicao_amostra = fim_amostra
sf.write(str(saida), np.concatenate(partes), 24000, subtype="PCM_16", format="WAV")
info = sf.info(str(saida))
if info.samplerate != 24000 or info.channels != 1 or info.frames != posicao_amostra or info.format != "WAV" or info.subtype != "PCM_16":
    raise ValueError("WAV candidato diverge do formato ou das amostras esperadas.")
with saida.open("rb") as arquivo:
    sha_wav = hashlib.file_digest(arquivo, "sha256").hexdigest()
dados = {
    "sha256Wav": sha_wav,
    "sha256Texto": hashlib.sha256(texto.encode("utf-8")).hexdigest(),
    "trechos": intervalos,
}
with lateral.open("x", encoding="utf-8", newline="\n") as arquivo:
    json.dump(dados, arquivo, ensure_ascii=False, indent=2)
```

## Prazo, isolamento e publicação posteriores

Antes da síntese, escolha explicitamente um prazo em segundos por fala, além do prazo do lote. O valor depende da máquina e precisa ser aprovado pelo operador; esta preparação não mede desempenho. Para cada fala, crie uma raiz exclusiva de tentativa em volume local, fora da árvore de publicação; para aula, crie dentro dela a pasta do slug. Os nomes derivados de índice precisam estar livres. O processo deve ser supervisionado por um mecanismo Windows que aguarde até o prazo, encerre o processo e seus descendentes ao vencer, aguarde sua saída e registre falha por prazo. Um código de saída diferente de zero registra falha com causa; qualquer falha encerra a tentativa. Downloads, quando autorizados, devem ter prazo próprio antes da síntese; carregamento do modelo e síntese ficam sujeitos ao prazo da fala.

O exemplo abaixo ilustra a supervisão posterior no **Windows PowerShell 5.1**, com `$prazoSegundos` inteiro, positivo e aprovado pelo operador, limitado a 2.147.483 segundos. Prepare `$candidato` como raiz exclusiva da tentativa, incluindo a subpasta `conversas-dificeis-01`; prepare também `$pastaWav` em volume local autorizado. Os arquivos candidatos são de trabalho. Na expiração, o comando nativo [`taskkill /PID ... /T /F`](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) solicita o encerramento do processo identificado e dos filhos; sua execução e a espera do processo principal têm limites adicionais de dez segundos cada. Registre a falha, o código do `taskkill` e os detalhes do incidente. A confirmação do encerramento completo dos descendentes exige verificação posterior no ambiente; uma falha ou incerteza no encerramento bloqueia a publicação e exige intervenção do operador.

```powershell
Set-Location "$env:TEMP\opencode\mind-narracao-kokoro"
$fonte = "$env:TEMP\opencode\issue-154-roteiros-producao-20261221.json"
if ($prazoSegundos -isnot [int] -or $prazoSegundos -lt 1 -or $prazoSegundos -gt 2147483) {
    throw "Informe prazo inteiro entre 1 e 2147483 segundos."
}
$processo = Start-Process -FilePath (Resolve-Path ".\.venv\Scripts\python.exe") -ArgumentList @("narrar.py", "aula", "`"$fonte`"", "conversas-dificeis-01", "1", "trechos-0001.json", "`"$candidato`"") -PassThru
if (-not $processo.WaitForExit([int]($prazoSegundos * 1000))) {
    $encerramento = Start-Process -FilePath "$env:SystemRoot\System32\taskkill.exe" -ArgumentList @("/PID", "$($processo.Id)", "/T", "/F") -PassThru
    if (-not $encerramento.WaitForExit(10000)) {
        $encerramento.Kill()
        throw "Prazo de síntese excedido; taskkill excedeu o prazo. Intervenção necessária."
    }
    $codigoEncerramento = $encerramento.ExitCode
    if (-not $processo.WaitForExit(10000)) {
        throw "Prazo de síntese excedido; taskkill retornou $codigoEncerramento e processo continua ativo. Intervenção necessária."
    }
    throw "Prazo de síntese excedido; taskkill retornou $codigoEncerramento. Tentativa falhou; confirme o encerramento dos descendentes."
}
if ($processo.ExitCode -ne 0) {
    throw "Síntese falhou com código $($processo.ExitCode)."
}
```

Uma interrupção durante a gravação pode deixar WAV ou JSON parcial, ausente ou divergente. Preserve ambos isolados e identificados como falhos, sem apagá-los, sobrescrevê-los ou tratá-los como concluídos. Para refazer, inicie tentativa nova em outra pasta. Após saída zero, confira ambos os hashes, decodificação, duração, limites e validação auditiva integral. Disponibilize o **par conjuntamente** somente depois de sucesso; duas operações independentes de renomeação de arquivos não garantem visibilidade atômica do par. A publicação exige mecanismo comprovado de promoção atômica do conjunto sem substituição no mesmo volume; colisão ou falha bloqueia a entrega. A política de retenção e eventual descarte dependem de autorização explícita.

## Correspondência com as fontes de produção #154

A fonte de aulas informada contém 18 aulas e 95 slides. Para cada aula, use `slug` literalmente; para cada slide, use `indice` e `narracao` literais, conferindo que o índice corresponde à posição 1-based em `slides`. Para a gravação, o manifesto candidato contém 43 objetos `falas`: selecione somente `falas[i-1].texto`, confira `indice == i` e `wav == f"{i:04d}.wav"`. Use o plano candidato de pausas somente para nomes e ordem de cenas; não sintetize `orientacoes_producao`, `orientacoes`, `cenas.texto`, `destaque`, rótulos ou nomes de falantes como prefixo. Os quatro textos dos itens 36 a 39 são falas literais separadas; os marcadores `1.` a `4.` são metadados.

As dez pausas são arquivos dedicados `pausa-01.wav` a `pausa-10.wav`, sem JSON: silêncio digital com cada amostra igual a zero, WAV PCM16 mono a 24.000 Hz. O [plano de produção](plano-producao-live-154.md) registra as metas nominais abaixo: P02 e P10 foram aprovadas pela coordenação e as demais derivam do roteiro. São metas, ainda sem medição. Na aceitação futura, compare a contagem de frames decodificados de cada arquivo com a coluna de metas externas, e confirme que cada amostra é zero; erro de um frame ou amostra diferente de zero falha a verificação. Confira também 21.720.000 frames no conjunto.

| WAV               |                    Meta | Frames a 24 kHz |
| ----------------- | ----------------------: | --------------: |
| `pausa-01.wav`    |                    60 s |       1.440.000 |
| `pausa-02.wav`    |                    60 s |       1.440.000 |
| `pausa-03.wav`    |                   120 s |       2.880.000 |
| `pausa-04.wav`    |                   180 s |       4.320.000 |
| `pausa-05.wav`    |                    60 s |       1.440.000 |
| `pausa-06.wav`    |                    60 s |       1.440.000 |
| `pausa-07.wav`    |                   120 s |       2.880.000 |
| `pausa-08.wav`    |                   180 s |       4.320.000 |
| `pausa-09.wav`    |                    60 s |       1.440.000 |
| `pausa-10.wav`    |                     5 s |         120.000 |
| **Total nominal** | **905 s / 15 min 05 s** |  **21.720.000** |

P04/P05 e P08/P09 permanecem arquivos distintos. As pausas avançam a cronologia e não geram cues ou JSON. A composição deve usar as mesmas fontes aprovadas e versões identificadas pelos respectivos hashes.

Na futura produção autorizada, registre o SHA-256 dos bytes de cada JSON aprovado, identidade da aula ou gravação, posição, índice, campo de fala literal, trechos e nomes finais dos pares. Compare o conjunto com as listas inteiras: ausências, duplicações, extras, slugs repetidos, índices divergentes, diferenças entre a concatenação dos trechos e o texto da fala, hashes divergentes, intervalos fora dos limites ou sem correspondência com os blocos reais bloqueiam o lote. Confira ordenação, continuidade, cobertura do texto em UTF-16 e dos frames reais do WAV; ouça os WAVs de fala confrontando-os com o texto literal e confira as pausas aprovadas. Nenhum lote real foi gerado ou verificado nesta etapa.

## Limites para Modal

Modal é previsto na stack informada; a presente receita é uma **candidata local Windows**, sem homologação e sem autorização de produção. A [documentação oficial de Modal](https://modal.com/docs/guide/images) informa que funções usam imagens Linux/Debian por padrão. A execução prevista em Modal exige adaptação e autorização próprias, preservando Kokoro v1.0, voz ou vozes sintéticas aprovadas, integridade dos hashes e contrato dos pares. A documentação de [Volumes](https://modal.com/docs/guide/volumes) registra commits automáticos em segundo plano, atualizações concorrentes com último escritor vencedor e necessidade de `commit`/`reload` para visibilidade. Uma pasta em Volume, isoladamente, não comprova publicação atômica do par WAV/JSON: a solução de isolamento, persistência e disponibilização precisa ser demonstrada no ambiente autorizado. Custos, acesso, transferência de dados e retenção também exigem aprovação. Nenhuma conta ou execução Modal foi acessada nesta etapa.

Registre também versão resolvida das dependências, hashes apresentados, velocidade 1, voz, sistema e revisão do modelo para cada lote. O diretório e o cache de pesos são locais de trabalho, sem entrega de pesos.

## Limitações e validação posterior

- O catálogo oficial alerta sobre suporte fonético e dados limitados fora do inglês, degradação em falas muito curtas e aceleração em falas longas. O código oficial também alerta sobre possível truncamento acima de 510 caracteres fonéticos. Divida falas extensas em strings curtas na lista JSON, preservando um WAV final por fala e revisando a cobertura integral pelo ouvido.
- Na etapa autorizada, confirme que o arquivo abre e que seus metadados indicam WAV mono, PCM 16-bit e 24.000 Hz. Ouça integralmente cada fala acompanhando o roteiro; confira cortes, palavras omitidas, nomes próprios, números, datas, siglas, pausas, entonação, velocidade, ruídos, saturação e junções dos trechos. Rejeite e refaça a tentativa em outra pasta de saída, preservando slug e índice; alterações no roteiro exigem aprovação editorial e identificação da versão.
- Registrar aprovador, data, arquivo e resultado; escutar uma amostra representativa antes de produzir todo o lote. A qualidade, o tempo em CPU e a pronúncia nesta máquina permanecem desconhecidos.

## Licença e atribuição

O [model card oficial](https://huggingface.co/hexgrad/Kokoro-82M) declara os pesos Apache-2.0 e acolhe implantação comercial; a voz `pf_dora.pt` integra o mesmo repositório com licença indicada no nível do modelo. A [licença Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) regula a obra licenciada e sua distribuição. O modelo divulga dados de treinamento CC BY 3.0 e CC BY 4.0, com atribuições na seção Creative Commons do model card. Preserve o registro dessas atribuições para revisão de conformidade.

Crédito sugerido para a documentação do lote: “Narração sintetizada com Kokoro-82M v1.0, voz pf_dora, modelo de hexgrad e colaboradores, Apache License 2.0: https://huggingface.co/hexgrad/Kokoro-82M. Dados de treinamento e atribuições: seção Creative Commons Attribution do model card.”

As fontes consultadas não apresentam uma licença específica para cada WAV gerado nem determinam direitos autorais sobre a saída. Avalie os direitos dos roteiros e eventuais direitos aplicáveis ao áudio antes da distribuição. O crédito sugerido é registro de proveniência, sem afirmação de obrigação de atribuição em todo WAV. Não redistribua pesos.
