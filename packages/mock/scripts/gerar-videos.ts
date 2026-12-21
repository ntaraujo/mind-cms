import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { Effect, Schema } from "effect";

import type { Pilar } from "@mind/contrato";

import { exigir, lerDocumento } from "../src/dados/markdown";
import { lerFala, prepararNarracao } from "./cronologia-narracao";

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
  throw new Error(
    "Uso: gerar-videos.ts <fonte.ttf> <pasta-wav> <roteiro.json> <manifesto-visual.json> <pasta-artes> <pasta-saída-nova> <prazo-lote-ms>",
  );
}
const prazo = Number(prazoTexto);
if (!Number.isInteger(prazo) || prazo < 1 || prazo > 2_147_483_647)
  throw new Error("O prazo do lote deve ser inteiro em milissegundos");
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
const verificarPrazo = () => {
  sinal.throwIfAborted();
  if (Date.now() >= limite) throw new Error("Prazo do lote excedido");
};

const pastaConteudo = new URL("../../seed/conteudo/", import.meta.url);
const pilares: Readonly<Record<string, Pilar>> = {
  Flow: "flow",
  Focus: "focus",
  Mastery: "mastery",
};
const jornadas = readFileSync(new URL("jornadas.md", pastaConteudo), "utf8")
  .replace(/\r\n/g, "\n")
  .split(/^## /m)
  .slice(1)
  .map((bloco) => {
    const cabecalho = bloco.slice(0, bloco.indexOf("\n")).trim();
    const [nome] = cabecalho.split(" · ");
    return Effect.runSync(
      exigir(
        "jornadas.md",
        "jornada conhecida",
        pilares[Effect.runSync(exigir("jornadas.md", "nome", nome))],
      ),
    );
  });
const arquivosAulas = readdirSync(new URL("aulas/", pastaConteudo))
  .filter((nome) => nome.endsWith(".md"))
  .sort();
const cursos = readdirSync(new URL("cursos/", pastaConteudo))
  .filter((nome) => nome.endsWith(".md"))
  .sort()
  .map((arquivo) => {
    const documento = Effect.runSync(
      lerDocumento(
        arquivo,
        readFileSync(new URL(`cursos/${arquivo}`, pastaConteudo), "utf8"),
      ),
    );
    const nome = Effect.runSync(
      exigir(arquivo, "a jornada", documento.frente.get("jornada")),
    );
    const pilar = Effect.runSync(
      exigir(arquivo, "jornada conhecida", pilares[nome]),
    );
    const posicao = jornadas.indexOf(pilar);
    if (posicao < 0)
      throw new Error(`${arquivo}: jornada ausente em jornadas.md`);
    return {
      prefixo: arquivo.replace(/\.md$/, ""),
      pilar,
      titulo: documento.titulo,
      posicao,
      ordem: Number(
        Effect.runSync(
          exigir(arquivo, "a ordem", documento.frente.get("ordem")),
        ),
      ),
    };
  })
  .sort((a, b) => a.posicao - b.posicao || a.ordem - b.ordem);
const aulas = cursos.flatMap((curso) =>
  arquivosAulas
    .filter((nome) => new RegExp(`^${curso.prefixo}-\\d+\\.md$`).test(nome))
    .map((arquivo) => {
      const documento = Effect.runSync(
        lerDocumento(
          arquivo,
          readFileSync(new URL(`aulas/${arquivo}`, pastaConteudo), "utf8"),
        ),
      );
      const tipo = Effect.runSync(
        exigir(arquivo, "o tipo", documento.frente.get("tipo")),
      );
      if (tipo !== "vídeo" && tipo !== "texto")
        throw new Error(`${arquivo}: tipo de aula desconhecido "${tipo}"`);
      return {
        slug: arquivo.replace(/\.md$/, "").replace(`${curso.pilar}-`, ""),
        tipo,
        pilar: curso.pilar,
        cursoTitulo: curso.titulo,
      };
    }),
);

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
const roteiros = Schema.decodeUnknownSync(roteiroSchema)(
  JSON.parse(
    await readFile(roteiroArquivo, { encoding: "utf8", signal: sinal }),
  ),
  { onExcessProperty: "error" },
);
const aulasVideo = aulas.filter((aula) => aula.tipo === "vídeo");
const slugsCatalogo = new Set(aulasVideo.map((aula) => aula.slug));
if (aulasVideo.length !== 18 || slugsCatalogo.size !== 18)
  throw new Error(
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
  throw new Error("Os roteiros devem corresponder aos 18 slugs do catálogo");
for (const roteiro of roteiros) {
  if (roteiro.slides.length === 0 || roteiro.slides.length > 9999)
    throw new Error(`${roteiro.slug}: quantidade inválida de slides`);
  for (const [posicao, slide] of roteiro.slides.entries()) {
    if (
      slide.indice !== posicao + 1 ||
      slide.titulo.trim().length === 0 ||
      slide.visual.trim().length === 0 ||
      slide.narracao.trim().length === 0
    )
      throw new Error(`${roteiro.slug}: slide ${posicao + 1} inválido`);
  }
}

const manifestoVisualSchema = Schema.Array(
  Schema.Struct({
    slug: Schema.String,
    indice: Schema.Finite,
    visual: Schema.String,
    sha256: Schema.String,
  }),
);
const manifestoVisual = Schema.decodeUnknownSync(manifestoVisualSchema)(
  JSON.parse(
    await readFile(manifestoVisualArquivo, { encoding: "utf8", signal: sinal }),
  ),
  { onExcessProperty: "error" },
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
  throw new Error("O manifesto visual deve conter uma entrada por slide");
for (const roteiro of roteiros) {
  for (const slide of roteiro.slides) {
    const arte = artesPorChave.get(`${roteiro.slug}/${slide.indice}`);
    if (
      arte === undefined ||
      arte.visual !== slide.visual ||
      !/^[a-f0-9]{64}$/.test(arte.sha256)
    )
      throw new Error(
        `${roteiro.slug}/${slide.indice}: manifesto visual inválido`,
      );
  }
}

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

const ffmpeg = async (args: readonly string[], cwd: string) => {
  verificarPrazo();
  let prazoExpirado = false;
  let ffmpegFalhou = false;
  await new Promise<void>((concluir, falhar) => {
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
      falhar(
        new Error("Prazo do lote excedido durante FFmpeg", {
          cause: erro === undefined ? prazoSinal.reason : erro,
        }),
      );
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
      if (erro !== undefined) falhar(erro);
      else if (codigo === 0) concluir();
      else {
        falhar(new Error(`ffmpeg terminou: código ${codigo}, sinal ${motivo}`));
      }
    });
    prazoSinal.addEventListener("abort", aoExpirar, { once: true });
    if (prazoSinal.aborted) aoExpirar();
  }).catch((causa) => {
    ffmpegFalhou = true;
    if (causa instanceof Error) {
      console.error(
        `etapa=ffmpeg evento=${prazoExpirado ? "prazo" : "falha"} ${diagnosticoErroFFmpeg(causa)}`,
      );
    } else {
      console.error("etapa=ffmpeg evento=falha codigo=CAUSA_NAO_RECONHECIDA");
    }
    process.exitCode = 1;
  });
  if (ffmpegFalhou) return false;
  verificarPrazo();
  return true;
};

const destino = resolve(saida);
if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
const preparacao = await mkdtemp(
  join(dirname(destino), `.${basename(destino)}-`),
);
const lote = join(preparacao, "lote");
const trabalho = join(preparacao, "trabalho");
await mkdir(lote);
await mkdir(trabalho);
await writeFile(
  join(trabalho, "fonte.ttf"),
  await readFile(fonte, { signal: sinal }),
  {
    signal: sinal,
  },
);

const slugs = new Set<string>();
let ffmpegExpirou = false;
for (const aula of aulasVideo) {
  const roteiro = roteirosPorSlug.get(aula.slug);
  if (roteiro === undefined) throw new Error(`${aula.slug}: roteiro ausente`);
  verificarPrazo();
  if (slugs.has(aula.slug)) throw new Error(`Slug duplicado: ${aula.slug}`);
  slugs.add(aula.slug);
  const falas = [];
  for (const slide of roteiro.slides) {
    const caminho = join(
      pastaWav,
      aula.slug,
      `${String(slide.indice).padStart(4, "0")}.wav`,
    );
    falas.push(await lerFala(caminho, slide.narracao, null, sinal));
  }
  const narracao = prepararNarracao(falas);
  const pastaAula = join(trabalho, aula.slug);
  await mkdir(pastaAula);
  const pcm = join(pastaAula, "audio.pcm");
  await writeFile(pcm, narracao.pcm, { signal: sinal });
  const entradasArtes: string[] = [];
  const composicao: string[] = [];
  for (const [indice, slide] of roteiro.slides.entries()) {
    const arte = artesPorChave.get(`${aula.slug}/${slide.indice}`);
    if (arte === undefined)
      throw new Error(`${aula.slug}/${slide.indice}: arte ausente`);
    const nome = `${String(slide.indice).padStart(4, "0")}.png`;
    const arquivo = await readFile(join(pastaArtes, aula.slug, nome), {
      signal: sinal,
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
      throw new Error(`${aula.slug}/${slide.indice}: PNG ou hash inválido`);
    const caminho = join(pastaAula, nome);
    await writeFile(caminho, arquivo, { signal: sinal });
    entradasArtes.push("-loop", "1", "-framerate", "25", "-i", caminho);
    const intervalo = narracao.intervalos[indice];
    if (intervalo === undefined)
      throw new Error(`${aula.slug}/${slide.indice}: intervalo ausente`);
    composicao.push(
      `[${indice === 0 ? "0:v" : `arte${indice}`}][${indice + 2}:v]overlay=x=704:y=160:enable='between(n,${intervalo.inicioQuadro},${intervalo.fimQuadro - 1})'[arte${indice + 1}]`,
    );
  }
  const filtros = [
    `drawbox=x=96:y=600:w=${1280 - 192}:h=6:color=0x2c2d3d:t=fill`,
  ];
  for (const [indice, intervalo] of narracao.intervalos.entries()) {
    const slide = roteiro.slides[indice];
    if (slide === undefined) throw new Error(`${aula.slug}: slide ausente`);
    const nomeFala = `${aula.slug}/fala-${indice}.txt`;
    const nomeRotulo = `${aula.slug}/rotulo-${indice}.txt`;
    await writeFile(join(trabalho, nomeFala), quebrarTitulo(slide.titulo), {
      signal: sinal,
    });
    await writeFile(
      join(trabalho, nomeRotulo),
      `${aula.cursoTitulo.toUpperCase()}  ·  ${indice + 1}/${roteiro.slides.length}`,
      { signal: sinal },
    );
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
  const ultimo = narracao.intervalos.at(-1);
  if (ultimo === undefined) throw new Error(`${aula.slug}: roteiro vazio`);
  composicao.push(`[tela${roteiro.slides.length}]${filtros.join(",")}[video]`);
  const ffmpegConcluido = await ffmpeg(
    [
      "-f",
      "lavfi",
      "-i",
      `color=c=0x13131a:s=1280x720:r=25:d=${ultimo.fimQuadro / 25}`,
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
  await writeFile(join(lote, `${aula.slug}.vtt`), narracao.vtt, {
    signal: sinal,
  });
  console.log(
    `${aula.slug}: ${roteiro.slides.length} falas, ${narracao.amostras} amostras`,
  );
}
if (!ffmpegExpirou) {
  verificarPrazo();
  if (slugs.size === 0) throw new Error("Acervo sem aulas em vídeo");
  if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
  verificarPrazo();
  publicando = true;
  await rename(lote, destino);
  console.log(`Lote publicado: ${destino}`);
}
