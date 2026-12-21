import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { BunRuntime } from "@effect/platform-bun";
import { Cause, Data, Effect, Exit, Runtime, Schema } from "effect";

import type { Pilar } from "@mind/contrato";

import { lerDocumento } from "../src/dados/markdown";
import { lerFala, prepararNarracao } from "./cronologia-narracao";

/** Argumentos, conteúdo, roteiros, artes ou destino fora do que o lote exige. */
class EntradaVideosInvalida extends Data.TaggedError("EntradaVideosInvalida")<{
  readonly motivo: string;
}> {
  override readonly message = this.motivo;
}

/** Documento Markdown do conteúdo que a leitura não aceitou. */
class DocumentoConteudoInvalido extends Data.TaggedError(
  "DocumentoConteudoInvalido",
)<{ readonly arquivo: string; readonly cause: unknown }> {
  override readonly message =
    this.cause instanceof Error
      ? this.cause.message
      : `${this.arquivo}: documento inválido`;
}

/** Leitura, decodificação ou escrita de arquivo do lote falhou. */
class FalhaEtapaVideos extends Data.TaggedError("FalhaEtapaVideos")<{
  readonly etapa:
    | "conteudo"
    | "roteiro"
    | "manifesto_visual"
    | "fonte"
    | "preparacao"
    | "audio"
    | "arte"
    | "tela"
    | "legenda"
    | "publicacao";
  readonly cause: unknown;
}> {
  override readonly message = `Falha na etapa ${this.etapa}`;
}

/** O lote foi interrompido por sinal ou pelo prazo do sinal de aborto. */
class LoteInterrompido extends Data.TaggedError("LoteInterrompido")<{
  readonly causa: unknown;
}> {
  override readonly message =
    this.causa instanceof Error ? this.causa.message : "Lote interrompido";
}

/** O prazo do lote venceu entre duas etapas. */
class PrazoLoteExcedido extends Data.TaggedError("PrazoLoteExcedido") {
  override readonly message = "Prazo do lote excedido";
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
  Effect.fail(new EntradaVideosInvalida({ motivo }));

const naEtapa = (etapa: FalhaEtapaVideos["etapa"]) => (causa: unknown) =>
  new FalhaEtapaVideos({ etapa, cause: causa });

const exigir = <T>(
  origem: string,
  nome: string,
  valor: T | undefined,
): Effect.Effect<T, EntradaVideosInvalida> =>
  valor === undefined
    ? invalida(`${origem}: falta ${nome}`)
    : Effect.succeed(valor);

const pastaConteudo = new URL("../../seed/conteudo/", import.meta.url);

const lerConteudo = (caminho: string) =>
  Effect.try({
    try: () => readFileSync(new URL(caminho, pastaConteudo), "utf8"),
    catch: naEtapa("conteudo"),
  });

const listarConteudo = (pasta: string) =>
  Effect.try({
    try: () =>
      readdirSync(new URL(pasta, pastaConteudo))
        .filter((nome) => nome.endsWith(".md"))
        .sort(),
    catch: naEtapa("conteudo"),
  });

const lerDocumentoConteudo = (arquivo: string, texto: string) =>
  Effect.try({
    try: () => lerDocumento(arquivo, texto),
    catch: (causa) => new DocumentoConteudoInvalido({ arquivo, cause: causa }),
  });

const pilares: Readonly<Record<string, Pilar>> = {
  Flow: "flow",
  Focus: "focus",
  Mastery: "mastery",
};

const roteiroSchema = Schema.Array(
  Schema.Struct({
    slug: Schema.String,
    slides: Schema.Array(
      Schema.Struct({
        indice: Schema.Finite,
        titulo: Schema.String,
        visual: Schema.String,
        narracao: Schema.String,
      }),
    ),
  }),
);

const manifestoVisualSchema = Schema.Array(
  Schema.Struct({
    slug: Schema.String,
    indice: Schema.Finite,
    visual: Schema.String,
    sha256: Schema.String,
  }),
);

const corDoPilar: Record<Pilar, string> = {
  flow: "0xff7057",
  focus: "0x9843ff",
  mastery: "0x68ee95",
};

const quebrarTitulo = (titulo: string) => {
  const linhas: string[] = [];
  let linha = "";
  for (const palavra of titulo.split(" ")) {
    if (linha.length > 0 && linha.length + palavra.length + 1 > 18) {
      linhas.push(linha);
      linha = palavra;
    } else if (linha.length === 0) {
      linha = palavra;
    } else {
      linha += ` ${palavra}`;
    }
  }
  linhas.push(linha);
  return linhas.join("\n");
};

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
const gerar = Effect.gen(function* () {
  const [
    fonte,
    pastaWav,
    roteiroArquivo,
    manifestoVisualArquivo,
    pastaArtes,
    saida,
    prazoTexto,
    ...argumentosExtras
  ] = Bun.argv.slice(2);
  if (
    fonte === undefined ||
    pastaWav === undefined ||
    roteiroArquivo === undefined ||
    manifestoVisualArquivo === undefined ||
    pastaArtes === undefined ||
    saida === undefined ||
    prazoTexto === undefined ||
    argumentosExtras.length > 0
  ) {
    return yield* invalida(
      "Uso: gerar-videos.ts <fonte.ttf> <pasta-wav> <roteiro.json> <manifesto-visual.json> <pasta-artes> <pasta-saída-nova> <prazo-lote-ms>",
    );
  }
  const prazo = Number(prazoTexto);
  if (!Number.isInteger(prazo) || prazo < 1 || prazo > 2_147_483_647)
    return yield* invalida("O prazo do lote deve ser inteiro em milissegundos");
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
    (): Effect.Effect<void, LoteInterrompido | PrazoLoteExcedido> => {
      if (sinal.aborted)
        return Effect.fail(new LoteInterrompido({ causa: sinal.reason }));
      if (Date.now() >= limite) return Effect.fail(new PrazoLoteExcedido());
      return Effect.void;
    },
  );

  const textoJornadas = yield* lerConteudo("jornadas.md");
  const jornadas = yield* Effect.forEach(
    textoJornadas.replace(/\r\n/g, "\n").split(/^## /m).slice(1),
    (bloco) => {
      const cabecalho = bloco.slice(0, bloco.indexOf("\n")).trim();
      const [nome] = cabecalho.split(" · ");
      return exigir("jornadas.md", "nome", nome).pipe(
        Effect.flatMap((conhecido) =>
          exigir("jornadas.md", "jornada conhecida", pilares[conhecido]),
        ),
      );
    },
  );
  const arquivosAulas = yield* listarConteudo("aulas/");
  const arquivosCursos = yield* listarConteudo("cursos/");
  const cursos = (yield* Effect.forEach(arquivosCursos, (arquivo) =>
    Effect.gen(function* () {
      const documento = yield* lerDocumentoConteudo(
        arquivo,
        yield* lerConteudo(`cursos/${arquivo}`),
      );
      const nome = yield* exigir(
        arquivo,
        "a jornada",
        documento.frente.get("jornada"),
      );
      const pilar = yield* exigir(arquivo, "jornada conhecida", pilares[nome]);
      const posicao = jornadas.indexOf(pilar);
      if (posicao < 0)
        return yield* invalida(`${arquivo}: jornada ausente em jornadas.md`);
      return {
        prefixo: arquivo.replace(/\.md$/, ""),
        pilar,
        titulo: documento.titulo,
        posicao,
        ordem: Number(
          yield* exigir(arquivo, "a ordem", documento.frente.get("ordem")),
        ),
      };
    }),
  )).sort((a, b) => a.posicao - b.posicao || a.ordem - b.ordem);
  const aulas = (yield* Effect.forEach(cursos, (curso) =>
    Effect.forEach(
      arquivosAulas.filter((nome) =>
        new RegExp(`^${curso.prefixo}-\\d+\\.md$`).test(nome),
      ),
      (arquivo) =>
        Effect.gen(function* () {
          const documento = yield* lerDocumentoConteudo(
            arquivo,
            yield* lerConteudo(`aulas/${arquivo}`),
          );
          const tipo = yield* exigir(
            arquivo,
            "o tipo",
            documento.frente.get("tipo"),
          );
          if (tipo !== "vídeo" && tipo !== "texto")
            return yield* invalida(
              `${arquivo}: tipo de aula desconhecido "${tipo}"`,
            );
          return {
            slug: arquivo.replace(/\.md$/, "").replace(`${curso.pilar}-`, ""),
            tipo,
            pilar: curso.pilar,
            cursoTitulo: curso.titulo,
          };
        }),
    ),
  )).flat();

  const lerJson = (caminho: string, etapa: FalhaEtapaVideos["etapa"]) =>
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
  const roteiros = yield* lerJson(roteiroArquivo, "roteiro").pipe(
    Effect.flatMap((bruto) =>
      Schema.decodeUnknownEffect(roteiroSchema)(bruto, {
        onExcessProperty: "error",
      }).pipe(Effect.mapError(naEtapa("roteiro"))),
    ),
  );
  const aulasVideo = aulas.filter((aula) => aula.tipo === "vídeo");
  const slugsCatalogo = new Set(aulasVideo.map((aula) => aula.slug));
  if (aulasVideo.length !== 18 || slugsCatalogo.size !== 18)
    return yield* invalida(
      "O catálogo deve conter 18 slugs distintos de aulas em vídeo",
    );
  const roteirosPorSlug = new Map(
    roteiros.map((roteiro) => [roteiro.slug, roteiro]),
  );
  if (
    roteiros.length !== aulasVideo.length ||
    roteirosPorSlug.size !== roteiros.length ||
    roteiros.some((roteiro) => !slugsCatalogo.has(roteiro.slug))
  )
    return yield* invalida(
      "Os roteiros devem corresponder aos 18 slugs do catálogo",
    );
  for (const roteiro of roteiros) {
    if (roteiro.slides.length === 0 || roteiro.slides.length > 9999)
      return yield* invalida(`${roteiro.slug}: quantidade inválida de slides`);
    for (const [posicao, slide] of roteiro.slides.entries()) {
      if (
        slide.indice !== posicao + 1 ||
        slide.titulo.trim().length === 0 ||
        slide.visual.trim().length === 0 ||
        slide.narracao.trim().length === 0
      )
        return yield* invalida(
          `${roteiro.slug}: slide ${posicao + 1} inválido`,
        );
    }
  }

  const manifestoVisual = yield* lerJson(
    manifestoVisualArquivo,
    "manifesto_visual",
  ).pipe(
    Effect.flatMap((bruto) =>
      Schema.decodeUnknownEffect(manifestoVisualSchema)(bruto, {
        onExcessProperty: "error",
      }).pipe(Effect.mapError(naEtapa("manifesto_visual"))),
    ),
  );
  const artesPorChave = new Map(
    manifestoVisual.map((arte) => [`${arte.slug}/${arte.indice}`, arte]),
  );
  const quantidadeSlides = roteiros.reduce(
    (total, roteiro) => total + roteiro.slides.length,
    0,
  );
  if (
    manifestoVisual.length !== quantidadeSlides ||
    artesPorChave.size !== quantidadeSlides
  )
    return yield* invalida(
      "O manifesto visual deve conter uma entrada por slide",
    );
  for (const roteiro of roteiros) {
    for (const slide of roteiro.slides) {
      const arte = artesPorChave.get(`${roteiro.slug}/${slide.indice}`);
      if (
        arte === undefined ||
        arte.visual !== slide.visual ||
        !/^[a-f0-9]{64}$/.test(arte.sha256)
      )
        return yield* invalida(
          `${roteiro.slug}/${slide.indice}: manifesto visual inválido`,
        );
    }
  }

  const ffmpeg = (args: readonly string[], cwd: string) =>
    Effect.gen(function* () {
      yield* verificarPrazo;
      let prazoExpirado = false;
      const concluido = yield* Effect.callback<
        void,
        PrazoFFmpegExcedido | FalhaProcessoFFmpeg | SaidaFFmpegInvalida
      >((retomar) => {
        const processo = spawn(
          "ffmpeg",
          ["-nostdin", "-n", "-xerror", "-loglevel", "error", ...args],
          {
            cwd,
            signal: sinal,
            stdio: ["ignore", "ignore", "ignore"],
          },
        );
        let erro: Error | undefined;
        const aoExpirar = () => {
          prazoExpirado = true;
          const falha = new PrazoFFmpegExcedido({
            causa: erro === undefined ? prazoSinal.reason : erro,
          });
          // Como a rejeição da Promise que estava aqui, o desfecho do prazo só
          // chega depois do erro que o processo abortado emite em seguida.
          queueMicrotask(() => retomar(Effect.fail(falha)));
        };
        processo.once("error", (causa) => {
          erro = causa;
          if (prazoExpirado)
            console.error(
              `etapa=ffmpeg evento=erro_tardio ${diagnosticoErroFFmpeg(causa)}`,
            );
        });
        processo.once("close", (codigo, motivo) => {
          prazoSinal.removeEventListener("abort", aoExpirar);
          if (prazoExpirado) {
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
      }).pipe(
        Effect.as(true),
        Effect.catch((falha) =>
          Effect.sync(() => {
            console.error(
              `etapa=ffmpeg evento=${prazoExpirado ? "prazo" : "falha"} ${diagnosticoFalhaFFmpeg(falha)}`,
            );
            process.exitCode = 1;
            return false;
          }),
        ),
      );
      if (!concluido) return false;
      yield* verificarPrazo;
      return true;
    });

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

  // Os roteiros e as artes já foram conferidos contra o catálogo e o
  // manifesto visual; aqui cada aula e cada slide seguem com o que lhes
  // corresponde.
  const lotes = aulasVideo.flatMap((aula) => {
    const roteiro = roteirosPorSlug.get(aula.slug);
    return roteiro === undefined ? [] : [{ aula, roteiro }];
  });
  let ffmpegExpirou = false;
  for (const { aula, roteiro } of lotes) {
    yield* verificarPrazo;
    const slidesComArte = roteiro.slides.flatMap((slide) => {
      const arte = artesPorChave.get(`${aula.slug}/${slide.indice}`);
      return arte === undefined ? [] : [{ slide, arte }];
    });
    const falas = [];
    for (const { slide, arte } of slidesComArte) {
      const caminho = join(
        pastaWav,
        aula.slug,
        `${String(slide.indice).padStart(4, "0")}.wav`,
      );
      falas.push({
        ...(yield* lerFala(caminho, slide.narracao, null, sinal)),
        slide,
        arte,
      });
    }
    const narracao = yield* prepararNarracao(falas);
    const pastaAula = join(trabalho, aula.slug);
    yield* Effect.tryPromise({
      try: () => mkdir(pastaAula),
      catch: naEtapa("preparacao"),
    });
    const pcm = join(pastaAula, "audio.pcm");
    yield* Effect.tryPromise({
      try: () => writeFile(pcm, narracao.pcm, { signal: sinal }),
      catch: naEtapa("audio"),
    });
    const entradasArtes: string[] = [];
    const composicao: string[] = [];
    for (const [indice, intervalo] of narracao.intervalos.entries()) {
      const { slide, arte } = intervalo.segmento;
      const nome = `${String(slide.indice).padStart(4, "0")}.png`;
      const arquivo = yield* Effect.tryPromise({
        try: () =>
          readFile(join(pastaArtes, aula.slug, nome), {
            signal: sinal,
          }),
        catch: naEtapa("arte"),
      });
      if (
        arquivo.length < 24 ||
        !arquivo
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
        arquivo.readUInt32BE(8) !== 13 ||
        arquivo.toString("ascii", 12, 16) !== "IHDR" ||
        arquivo.readUInt32BE(16) !== 480 ||
        arquivo.readUInt32BE(20) !== 380 ||
        createHash("sha256").update(arquivo).digest("hex") !== arte.sha256
      )
        return yield* invalida(
          `${aula.slug}/${slide.indice}: PNG ou hash inválido`,
        );
      const caminho = join(pastaAula, nome);
      yield* Effect.tryPromise({
        try: () => writeFile(caminho, arquivo, { signal: sinal }),
        catch: naEtapa("arte"),
      });
      entradasArtes.push("-loop", "1", "-framerate", "25", "-i", caminho);
      composicao.push(
        `[${indice === 0 ? "0:v" : `arte${indice}`}][${indice + 2}:v]overlay=x=704:y=160:enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'[arte${indice + 1}]`,
      );
    }
    const filtros = [
      `drawbox=x=96:y=600:w=${1280 - 192}:h=6:color=0x2c2d3d:t=fill`,
    ];
    for (const [indice, intervalo] of narracao.intervalos.entries()) {
      const { slide } = intervalo.segmento;
      const nomeFala = `${aula.slug}/fala-${indice}.txt`;
      const nomeRotulo = `${aula.slug}/rotulo-${indice}.txt`;
      yield* Effect.tryPromise({
        try: () =>
          writeFile(join(trabalho, nomeFala), quebrarTitulo(slide.titulo), {
            signal: sinal,
          }),
        catch: naEtapa("tela"),
      });
      yield* Effect.tryPromise({
        try: () =>
          writeFile(
            join(trabalho, nomeRotulo),
            `${aula.cursoTitulo.toUpperCase()}  ·  ${indice + 1}/${roteiro.slides.length}`,
            { signal: sinal },
          ),
        catch: naEtapa("tela"),
      });
      const barra = Math.round(
        (1280 - 192) * ((indice + 1) / roteiro.slides.length),
      );
      const ativo = `enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'`;
      composicao.push(
        `color=c=0x13131a:s=640x360:r=25,drawtext=fontfile=fonte.ttf:textfile=${nomeFala}:fontcolor=0xffffff:fontsize=42:line_spacing=14:x=32:y=(h-text_h)/2:expansion=none,scale=560:315[texto${indice}]`,
        `[${indice === 0 ? `arte${roteiro.slides.length}` : `tela${indice}`}][texto${indice}]overlay=x=96:y=200:${ativo}[tela${indice + 1}]`,
      );
      filtros.push(
        `drawbox=x=96:y=600:w=${barra}:h=6:color=${corDoPilar[aula.pilar]}:t=fill:${ativo}`,
        `drawtext=fontfile=fonte.ttf:textfile=${nomeRotulo}:fontcolor=${corDoPilar[aula.pilar]}:fontsize=24:x=96:y=96:expansion=none:${ativo}`,
      );
    }
    composicao.push(
      `[tela${roteiro.slides.length}]${filtros.join(",")}[video]`,
    );
    const ffmpegConcluido = yield* ffmpeg(
      [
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
        ...entradasArtes,
        "-filter_complex",
        composicao.join(";"),
        "-map",
        "[video]",
        "-map",
        "1:a",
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
        join(lote, `${aula.slug}.mp4`),
      ],
      trabalho,
    );
    if (!ffmpegConcluido) {
      ffmpegExpirou = true;
      break;
    }
    yield* Effect.tryPromise({
      try: () =>
        writeFile(join(lote, `${aula.slug}.vtt`), narracao.vtt, {
          signal: sinal,
        }),
      catch: naEtapa("legenda"),
    });
    console.log(
      `${aula.slug}: ${roteiro.slides.length} falas, ${narracao.amostras} amostras`,
    );
  }
  if (!ffmpegExpirou) {
    yield* verificarPrazo;
    if (existsSync(destino))
      return yield* invalida(`Destino já existe: ${destino}`);
    yield* verificarPrazo;
    publicando = true;
    yield* Effect.tryPromise({
      try: () => rename(lote, destino),
      catch: naEtapa("publicacao"),
    });
    console.log(`Lote publicado: ${destino}`);
  }
});

// O runtime também interrompe a fibra num SIGINT ou SIGTERM e, ao fim do
// trecho sem interrupção, essa interrupção toma o lugar do desfecho. Por isso
// o próprio programa relata a falha e define o código de saída, e o
// encerramento usa esse código quando só houve a interrupção.
const programa = gerar.pipe(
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
