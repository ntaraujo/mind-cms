import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { BunRuntime } from "@effect/platform-bun";
import { Cause, Data, Effect, Exit, Runtime, Schema } from "effect";

import {
  lerFala,
  lerPausa,
  prepararNarracaoComPausas,
} from "./cronologia-narracao";

/** Argumentos, manifesto, plano ou destino fora do que a gravação exige. */
class EntradaGravacaoInvalida extends Data.TaggedError(
  "EntradaGravacaoInvalida",
)<{ readonly motivo: string }> {
  override readonly message = this.motivo;
}

/** Leitura, decodificação ou escrita de arquivo da gravação falhou. */
class FalhaEtapaGravacao extends Data.TaggedError("FalhaEtapaGravacao")<{
  readonly etapa:
    | "manifesto"
    | "plano"
    | "texto_aprovado"
    | "fonte"
    | "preparacao"
    | "audio"
    | "tela"
    | "legenda"
    | "publicacao";
  readonly cause: unknown;
}> {
  override readonly message = `Falha na etapa ${this.etapa}`;
}

/** A gravação foi interrompida por sinal ou pelo prazo do sinal de aborto. */
class GravacaoInterrompida extends Data.TaggedError("GravacaoInterrompida")<{
  readonly causa: unknown;
}> {
  override readonly message =
    this.causa instanceof Error ? this.causa.message : "Gravação interrompida";
}

/** O prazo da gravação venceu entre duas etapas. */
class PrazoGravacaoExcedido extends Data.TaggedError("PrazoGravacaoExcedido") {
  override readonly message = "Prazo da gravação excedido";
}

/** O prazo venceu com o FFmpeg em execução; a causa é o erro ou o prazo. */
class PrazoFFmpegExcedido extends Data.TaggedError("PrazoFFmpegExcedido")<{
  readonly causa: unknown;
}> {}

/** O processo do FFmpeg emitiu erro (não iniciou, foi abortado etc.). */
class FalhaProcessoFFmpeg extends Data.TaggedError("FalhaProcessoFFmpeg")<{
  readonly erro: Error;
}> {}

/** O FFmpeg terminou com código diferente de zero ou por sinal. */
class SaidaFFmpegInvalida extends Data.TaggedError("SaidaFFmpegInvalida")<{
  readonly codigo: number | null;
  readonly sinal: NodeJS.Signals | null;
}> {}

const invalida = (motivo: string) =>
  Effect.fail(new EntradaGravacaoInvalida({ motivo }));

const naEtapa = (etapa: FalhaEtapaGravacao["etapa"]) => (causa: unknown) =>
  new FalhaEtapaGravacao({ etapa, cause: causa });

const nomeLocal = (nome: string) =>
  nome.length > 0 &&
  nome !== "." &&
  nome !== ".." &&
  !/[\\/:*?"<>|\x00-\x1f]/.test(nome);

const manifestoSchema = Schema.Struct({
  sha256_fonte: Schema.String,
  falas: Schema.Array(
    Schema.Struct({
      indice: Schema.Finite,
      wav: Schema.String,
      falante: Schema.String,
      papel: Schema.String,
      rotulo_original: Schema.String,
      linha: Schema.Finite,
      texto: Schema.String,
    }),
  ),
  orientacoes_producao: Schema.Array(
    Schema.Struct({ linha: Schema.Finite, texto_original: Schema.String }),
  ),
});
const planoSchema = Schema.Struct({
  destaque: Schema.String,
  orientacoes: Schema.Array(
    Schema.Struct({
      linha: Schema.Finite,
      aposIndice: Schema.Finite,
      cenas: Schema.Array(
        Schema.Struct({ wav: Schema.String, texto: Schema.String }),
      ),
    }),
  ),
});

const quebrarTela = (texto: string) =>
  Effect.gen(function* () {
    const linhas: string[] = [];
    for (const paragrafo of texto.split("\n")) {
      let linha = "";
      for (const palavra of paragrafo.split(/\s+/)) {
        if (palavra.length > 48)
          return yield* invalida("Palavra longa demais para tela");
        if (linha.length > 0 && linha.length + palavra.length + 1 > 48) {
          linhas.push(linha);
          linha = palavra;
        } else {
          linha = linha.length === 0 ? palavra : `${linha} ${palavra}`;
        }
      }
      linhas.push(linha);
    }
    if (linhas.length > 12)
      return yield* invalida("Texto longo demais para tela");
    return linhas.join("\n");
  });

const codigoErroFFmpeg = (erro: Error) => {
  if (!("code" in erro)) return "SEM_CODIGO";
  switch (erro.code) {
    case "ABORT_ERR":
    case "ENOENT":
    case "EACCES":
    case "EPERM":
    case "EAGAIN":
    case "ENOMEM":
      return erro.code;
    default:
      return "CODIGO_NAO_RECONHECIDO";
  }
};
const diagnosticoErroFFmpeg = (erro: Error) => {
  const codigo = codigoErroFFmpeg(erro);
  if (erro.cause instanceof Error)
    return `codigo=${codigo} codigo_causa=${codigoErroFFmpeg(erro.cause)}`;
  return `codigo=${codigo}`;
};
const diagnosticoFalhaFFmpeg = (
  falha: PrazoFFmpegExcedido | FalhaProcessoFFmpeg | SaidaFFmpegInvalida,
) => {
  switch (falha._tag) {
    case "FalhaProcessoFFmpeg":
      return diagnosticoErroFFmpeg(falha.erro);
    case "PrazoFFmpegExcedido":
      return falha.causa instanceof Error
        ? `codigo=SEM_CODIGO codigo_causa=${codigoErroFFmpeg(falha.causa)}`
        : "codigo=SEM_CODIGO";
    case "SaidaFFmpegInvalida":
      return "codigo=SEM_CODIGO";
  }
};

// O cancelamento é o do próprio script: o AbortController (sinais) e o prazo
// abortam leituras, escritas e o FFmpeg, e a publicação ignora sinais. Por
// isso o programa inteiro roda sem interrupção do runtime (veja o fim do
// arquivo).
const gravar = Effect.gen(function* () {
  const [
    falasArquivo,
    textoAprovado,
    planoArquivo,
    pastaWav,
    fonte,
    nomeVideo,
    nomeLegenda,
    saida,
    prazoTexto,
    ...extras
  ] = Bun.argv.slice(2);
  if (
    falasArquivo === undefined ||
    textoAprovado === undefined ||
    planoArquivo === undefined ||
    pastaWav === undefined ||
    fonte === undefined ||
    nomeVideo === undefined ||
    nomeLegenda === undefined ||
    saida === undefined ||
    prazoTexto === undefined ||
    extras.length > 0
  ) {
    return yield* invalida(
      "Uso: gerar-gravacao.ts <falas.json> <texto-aprovado.md> <plano.json> <pasta-wav> <fonte.ttf> <nome.mp4> <nome.vtt> <pasta-saída-nova> <prazo-ms>",
    );
  }
  const prazo = Number(prazoTexto);
  if (!Number.isInteger(prazo) || prazo < 1 || prazo > 2_147_483_647)
    return yield* invalida("Prazo deve ser inteiro em milissegundos");
  const interrupcao = new AbortController();
  const prazoSinal = AbortSignal.timeout(prazo);
  const sinal = AbortSignal.any([prazoSinal, interrupcao.signal]);
  const limite = Date.now() + prazo;
  let publicando = false;
  for (const nome of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"] as const) {
    process.on(nome, () => {
      if (publicando) {
        console.error(
          `${nome} recebido durante a publicação; aguardando resultado.`,
        );
      } else {
        interrupcao.abort(new Error(`Interrompido por ${nome}`));
      }
    });
  }
  const verificarPrazo = Effect.suspend(
    (): Effect.Effect<void, GravacaoInterrompida | PrazoGravacaoExcedido> => {
      if (sinal.aborted)
        return Effect.fail(new GravacaoInterrompida({ causa: sinal.reason }));
      if (Date.now() >= limite) return Effect.fail(new PrazoGravacaoExcedido());
      return Effect.void;
    },
  );
  if (
    !nomeLocal(nomeVideo) ||
    !nomeVideo.toLowerCase().endsWith(".mp4") ||
    !nomeLocal(nomeLegenda) ||
    !nomeLegenda.toLowerCase().endsWith(".vtt")
  )
    return yield* invalida(
      "Os nomes de saída devem ser arquivos MP4 e VTT locais",
    );

  const lerJson = (caminho: string, etapa: FalhaEtapaGravacao["etapa"]) =>
    Effect.tryPromise({
      try: () => readFile(caminho, { encoding: "utf8", signal: sinal }),
      catch: naEtapa(etapa),
    }).pipe(
      Effect.flatMap((texto) =>
        Effect.try({
          try: (): unknown => JSON.parse(texto),
          catch: naEtapa(etapa),
        }),
      ),
    );
  const manifesto = yield* lerJson(falasArquivo, "manifesto").pipe(
    Effect.flatMap((bruto) =>
      Schema.decodeUnknownEffect(manifestoSchema)(bruto).pipe(
        Effect.mapError(naEtapa("manifesto")),
      ),
    ),
  );
  const plano = yield* lerJson(planoArquivo, "plano").pipe(
    Effect.flatMap((bruto) =>
      Schema.decodeUnknownEffect(planoSchema)(bruto, {
        onExcessProperty: "error",
      }).pipe(Effect.mapError(naEtapa("plano"))),
    ),
  );
  const conteudo = yield* Effect.tryPromise({
    try: () => readFile(textoAprovado, { signal: sinal }),
    catch: naEtapa("texto_aprovado"),
  });
  if (
    createHash("sha256").update(conteudo).digest("hex") !==
    manifesto.sha256_fonte
  )
    return yield* invalida("Texto aprovado diverge do manifesto de falas");
  const introducaoPerguntas = manifesto.falas[34];
  const fala38 = manifesto.falas[37];
  const fala39 = manifesto.falas[38];
  if (
    manifesto.falas.length !== 43 ||
    manifesto.orientacoes_producao.length !== 8 ||
    introducaoPerguntas === undefined ||
    fala38 === undefined ||
    fala39 === undefined
  )
    return yield* invalida("Manifesto deve conter 43 falas e oito orientações");
  const linhasFonte = conteudo.toString("utf8").split(/\r?\n/);
  let linhaAnterior = 0;
  const papeis = new Map<string, string>();
  for (const [posicao, fala] of manifesto.falas.entries()) {
    const linhaFonte = linhasFonte[fala.linha - 1];
    if (
      fala.indice !== posicao + 1 ||
      fala.wav !== `${String(fala.indice).padStart(4, "0")}.wav` ||
      fala.falante.trim().length === 0 ||
      fala.texto.trim().length === 0 ||
      /\r|\n\s*\n/.test(fala.texto) ||
      !Number.isInteger(fala.linha) ||
      fala.linha <= linhaAnterior ||
      linhaFonte === undefined
    )
      return yield* invalida(`Fala ${posicao + 1} inválida`);
    const numerada = fala.indice >= 36 && fala.indice <= 39;
    if (numerada) {
      const prefixo = `${fala.indice - 35}. `;
      if (
        !linhaFonte.startsWith(prefixo) ||
        linhaFonte.slice(prefixo.length) !== fala.texto ||
        fala.falante !== introducaoPerguntas.falante ||
        fala.papel !== introducaoPerguntas.papel ||
        fala.rotulo_original !== introducaoPerguntas.rotulo_original
      )
        return yield* invalida(`Fala ${fala.indice} diverge do texto aprovado`);
    } else {
      const correspondencia = /^\*\*([^*]+):\*\* (.+)$/.exec(linhaFonte);
      if (correspondencia === null)
        return yield* invalida(
          `Fala ${fala.indice} sem rótulo ou texto válido`,
        );
      const rotulo = correspondencia[1];
      const texto = correspondencia[2];
      if (
        rotulo === undefined ||
        texto === undefined ||
        rotulo !== fala.rotulo_original ||
        texto !== fala.texto
      )
        return yield* invalida(`Fala ${fala.indice} diverge do texto aprovado`);
      const partes = rotulo.split(" — ");
      if (partes.length === 2) {
        const [papel, pessoa] = partes;
        if (
          papel === undefined ||
          pessoa === undefined ||
          pessoa !== fala.falante ||
          papel.toLowerCase() !== fala.papel ||
          (papeis.has(pessoa) && papeis.get(pessoa) !== fala.papel)
        )
          return yield* invalida(
            `Identidade da fala ${fala.indice} divergente`,
          );
        papeis.set(pessoa, fala.papel);
      } else if (
        partes.length !== 1 ||
        rotulo !== fala.falante ||
        papeis.get(rotulo) !== fala.papel
      ) {
        return yield* invalida(`Identidade da fala ${fala.indice} divergente`);
      }
    }
    linhaAnterior = fala.linha;
  }
  for (const orientacao of manifesto.orientacoes_producao) {
    const linhaFonte = linhasFonte[orientacao.linha - 1];
    const prefixo = "**Produção:** ";
    if (
      linhaFonte === undefined ||
      !linhaFonte.startsWith(prefixo) ||
      linhaFonte.slice(prefixo.length) !== orientacao.texto_original
    )
      return yield* invalida(
        `Orientação ${orientacao.linha} diverge do texto aprovado`,
      );
  }
  const orientacoes = new Map(
    manifesto.orientacoes_producao.map((orientacao) => [
      orientacao.linha,
      orientacao,
    ]),
  );
  const itensPlano = new Map(
    plano.orientacoes.map((item) => [item.linha, item]),
  );
  if (
    orientacoes.size !== 8 ||
    plano.orientacoes.length !== 8 ||
    itensPlano.size !== 8
  )
    return yield* invalida(
      "Plano deve identificar cada uma das oito orientações uma vez",
    );
  if (
    !plano.destaque.includes(fala38.texto) ||
    !plano.destaque.includes(fala39.texto)
  )
    return yield* invalida("Destaque deve conter as perguntas 38 e 39");
  let numeroPausa = 0;
  let posicaoAnterior = 0;
  for (const item of plano.orientacoes) {
    if (!orientacoes.has(item.linha) || item.cenas.length === 0)
      return yield* invalida(`Orientação ${item.linha} ausente ou sem cenas`);
    const falaAnterior = manifesto.falas
      .filter((fala) => fala.linha < item.linha)
      .at(-1);
    if (falaAnterior === undefined)
      return yield* invalida(`Orientação ${item.linha} sem posição`);
    if (
      item.aposIndice !== falaAnterior.indice ||
      item.aposIndice <= posicaoAnterior
    )
      return yield* invalida(`Orientação ${item.linha}: posição incorreta`);
    posicaoAnterior = item.aposIndice;
    const quantidade = item.linha === 68 || item.linha === 119 ? 2 : 1;
    if (item.cenas.length !== quantidade)
      return yield* invalida(
        `Orientação ${item.linha}: quantidade de pausas inválida`,
      );
    if (
      quantidade === 2 &&
      new Set(item.cenas.map((cena) => cena.texto)).size !== 1
    )
      return yield* invalida(`Orientação ${item.linha}: telas devem coincidir`);
    for (const cena of item.cenas) {
      numeroPausa += 1;
      if (
        !nomeLocal(cena.wav) ||
        cena.wav !== `pausa-${String(numeroPausa).padStart(2, "0")}.wav` ||
        cena.texto.trim().length === 0
      )
        return yield* invalida(`Orientação ${item.linha}: cena inválida`);
      if (
        item.linha === 119 &&
        manifesto.falas
          .slice(35, 39)
          .some((pergunta) => !cena.texto.includes(pergunta.texto))
      )
        return yield* invalida(
          "Orientação 119 deve apresentar as quatro perguntas",
        );
    }
  }
  if (numeroPausa !== 10)
    return yield* invalida("Plano deve conter dez pausas");
  const segmentos = [];
  for (const fala of manifesto.falas) {
    const caminho = join(pastaWav, fala.wav);
    segmentos.push({
      ...(yield* lerFala(caminho, fala.texto, fala.falante, sinal)),
      tela:
        fala.indice === 40 || fala.indice === 41
          ? `${fala.falante}\n${plano.destaque}`
          : fala.falante,
      destaque: fala.indice === 40 || fala.indice === 41,
    });
    for (const item of plano.orientacoes) {
      if (item.aposIndice !== fala.indice) continue;
      for (const cena of item.cenas) {
        const caminhoCena = join(pastaWav, cena.wav);
        segmentos.push({
          ...(yield* lerPausa(caminhoCena, sinal)),
          tela: cena.texto,
          destaque: false,
        });
      }
    }
  }
  yield* verificarPrazo;
  const narracao = yield* prepararNarracaoComPausas(segmentos);

  const destino = resolve(saida);
  if (existsSync(destino))
    return yield* invalida(`Destino já existe: ${destino}`);
  const preparacao = yield* Effect.tryPromise({
    try: () => mkdtemp(join(dirname(destino), `.${basename(destino)}-`)),
    catch: naEtapa("preparacao"),
  });
  const lote = join(preparacao, "lote");
  const trabalho = join(preparacao, "trabalho");
  yield* Effect.tryPromise({
    try: () => mkdir(lote),
    catch: naEtapa("preparacao"),
  });
  yield* Effect.tryPromise({
    try: () => mkdir(trabalho),
    catch: naEtapa("preparacao"),
  });
  const bytesFonte = yield* Effect.tryPromise({
    try: () => readFile(fonte, { signal: sinal }),
    catch: naEtapa("fonte"),
  });
  yield* Effect.tryPromise({
    try: () =>
      writeFile(join(trabalho, "fonte.ttf"), bytesFonte, {
        signal: sinal,
      }),
    catch: naEtapa("fonte"),
  });
  const pcm = join(trabalho, "audio.pcm");
  yield* Effect.tryPromise({
    try: () => writeFile(pcm, narracao.pcm, { signal: sinal }),
    catch: naEtapa("audio"),
  });
  const filtros: string[] = [];
  for (const [indice, intervalo] of narracao.intervalos.entries()) {
    const segmento = intervalo.segmento;
    const nome = `tela-${indice}.txt`;
    const tela = yield* quebrarTela(segmento.tela);
    yield* Effect.tryPromise({
      try: () =>
        writeFile(join(trabalho, nome), tela, {
          signal: sinal,
        }),
      catch: naEtapa("tela"),
    });
    if (segmento.destaque)
      filtros.push(
        `drawbox=x=80:y=120:w=1120:h=520:color=0x2c2d3d:t=fill:enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'`,
      );
    filtros.push(
      `drawtext=fontfile=fonte.ttf:textfile=${nome}:fontcolor=0xffffff:fontsize=38:line_spacing=12:x=96:y=150:expansion=none:enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'`,
    );
  }
  yield* verificarPrazo;
  let prazoFFmpegExpirado = false;
  const executarFFmpeg = Effect.callback<
    void,
    PrazoFFmpegExcedido | FalhaProcessoFFmpeg | SaidaFFmpegInvalida
  >((retomar) => {
    const processo = spawn(
      "ffmpeg",
      [
        "-nostdin",
        "-n",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        `color=c=0x13131a:s=1280x720:r=25:d=${narracao.quadros / 25}`,
        "-f",
        "s16le",
        "-ar",
        "24000",
        "-ac",
        "1",
        "-i",
        pcm,
        "-vf",
        filtros.join(","),
        "-c:v",
        "libx264",
        "-tune",
        "stillimage",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-movflags",
        "+faststart",
        join(lote, nomeVideo),
      ],
      { cwd: trabalho, signal: sinal, stdio: ["ignore", "ignore", "ignore"] },
    );
    let erro: Error | undefined;
    const aoExpirar = () => {
      prazoFFmpegExpirado = true;
      const falha = new PrazoFFmpegExcedido({
        causa: erro === undefined ? prazoSinal.reason : erro,
      });
      // Como a rejeição da Promise que estava aqui, o desfecho do prazo só
      // chega depois do erro que o processo abortado emite em seguida.
      queueMicrotask(() => retomar(Effect.fail(falha)));
    };
    processo.once("error", (causa) => {
      erro = causa;
      if (prazoFFmpegExpirado)
        console.error(
          `etapa=ffmpeg evento=erro_tardio ${diagnosticoErroFFmpeg(causa)}`,
        );
    });
    processo.once("close", (codigo, motivo) => {
      prazoSinal.removeEventListener("abort", aoExpirar);
      if (prazoFFmpegExpirado) {
        console.error(
          `etapa=ffmpeg evento=close_tardio codigo_saida=${codigo} sinal=${motivo}`,
        );
        return;
      }
      if (codigo !== 0)
        console.error(
          `etapa=ffmpeg evento=close codigo_saida=${codigo} sinal=${motivo}`,
        );
      if (erro !== undefined)
        retomar(Effect.fail(new FalhaProcessoFFmpeg({ erro })));
      else if (codigo === 0) retomar(Effect.void);
      else
        retomar(
          Effect.fail(new SaidaFFmpegInvalida({ codigo, sinal: motivo })),
        );
    });
    prazoSinal.addEventListener("abort", aoExpirar, { once: true });
    if (prazoSinal.aborted) aoExpirar();
  });
  const ffmpegConcluido = yield* executarFFmpeg.pipe(
    Effect.as(true),
    Effect.catch((falha) =>
      Effect.sync(() => {
        console.error(
          `etapa=ffmpeg evento=${prazoFFmpegExpirado ? "prazo" : "falha"} ${diagnosticoFalhaFFmpeg(falha)}`,
        );
        process.exitCode = 1;
        return false;
      }),
    ),
  );
  if (ffmpegConcluido) {
    yield* verificarPrazo;
    yield* Effect.tryPromise({
      try: () =>
        writeFile(join(lote, nomeLegenda), narracao.vtt, { signal: sinal }),
      catch: naEtapa("legenda"),
    });
    yield* verificarPrazo;
    if (existsSync(destino))
      return yield* invalida(`Destino já existe: ${destino}`);
    yield* verificarPrazo;
    publicando = true;
    yield* Effect.tryPromise({
      try: () => rename(lote, destino),
      catch: naEtapa("publicacao"),
    });
    console.log(`Gravação publicada: ${destino}`);
  }
});

// O runtime também interrompe a fibra num SIGINT ou SIGTERM e, ao fim do
// trecho sem interrupção, essa interrupção toma o lugar do desfecho. Por isso
// o próprio programa relata a falha e define o código de saída, e o
// encerramento usa esse código quando só houve a interrupção.
const programa = gravar.pipe(
  Effect.catchCause((causa) =>
    Effect.logError(causa).pipe(
      Effect.andThen(
        Effect.sync(() => {
          process.exitCode = 1;
        }),
      ),
    ),
  ),
  Effect.uninterruptible,
);

const encerrar: Runtime.Teardown = (saida, aoSair) =>
  Exit.isFailure(saida) && Cause.hasInterruptsOnly(saida.cause)
    ? aoSair(typeof process.exitCode === "number" ? process.exitCode : 0)
    : Runtime.defaultTeardown(saida, aoSair);

BunRuntime.runMain(programa, { teardown: encerrar });
