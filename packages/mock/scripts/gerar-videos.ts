import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { Schema } from "effect";

import type { Pilar } from "@mind/contrato";

import { exigir, lerDocumento } from "../src/dados/markdown";
import { prepararNarracao } from "./cronologia-narracao";

const [
  fonte,
  pastaWav,
  roteiroArquivo,
  saida,
  prazoTexto,
  ...argumentosExtras
] = Bun.argv.slice(2);
if (
  fonte === undefined ||
  pastaWav === undefined ||
  roteiroArquivo === undefined ||
  saida === undefined ||
  prazoTexto === undefined ||
  argumentosExtras.length > 0
) {
  throw new Error(
    "Uso: gerar-videos.ts <fonte.ttf> <pasta-wav> <roteiro.json> <pasta-saída-nova> <prazo-lote-ms>",
  );
}
const prazo = Number(prazoTexto);
if (!Number.isInteger(prazo) || prazo < 1 || prazo > 2_147_483_647)
  throw new Error("O prazo do lote deve ser inteiro em milissegundos");
const interrupcao = new AbortController();
const sinal = AbortSignal.any([AbortSignal.timeout(prazo), interrupcao.signal]);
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
    return exigir(
      "jornadas.md",
      "jornada conhecida",
      pilares[exigir("jornadas.md", "nome", nome)],
    );
  });
const arquivosAulas = readdirSync(new URL("aulas/", pastaConteudo))
  .filter((nome) => nome.endsWith(".md"))
  .sort();
const cursos = readdirSync(new URL("cursos/", pastaConteudo))
  .filter((nome) => nome.endsWith(".md"))
  .sort()
  .map((arquivo) => {
    const documento = lerDocumento(
      arquivo,
      readFileSync(new URL(`cursos/${arquivo}`, pastaConteudo), "utf8"),
    );
    const nome = exigir(arquivo, "a jornada", documento.frente.get("jornada"));
    const pilar = exigir(arquivo, "jornada conhecida", pilares[nome]);
    const posicao = jornadas.indexOf(pilar);
    if (posicao < 0)
      throw new Error(`${arquivo}: jornada ausente em jornadas.md`);
    return {
      prefixo: arquivo.replace(/\.md$/, ""),
      pilar,
      titulo: documento.titulo,
      posicao,
      ordem: Number(exigir(arquivo, "a ordem", documento.frente.get("ordem"))),
    };
  })
  .sort((a, b) => a.posicao - b.posicao || a.ordem - b.ordem);
const aulas = cursos.flatMap((curso) =>
  arquivosAulas
    .filter((nome) => new RegExp(`^${curso.prefixo}-\\d+\\.md$`).test(nome))
    .map((arquivo) => {
      const documento = lerDocumento(
        arquivo,
        readFileSync(new URL(`aulas/${arquivo}`, pastaConteudo), "utf8"),
      );
      const tipo = exigir(arquivo, "o tipo", documento.frente.get("tipo"));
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

const corDoPilar: Record<Pilar, string> = {
  flow: "0xff7057",
  focus: "0x9843ff",
  mastery: "0x68ee95",
};

const ffmpeg = async (args: readonly string[], cwd: string) => {
  verificarPrazo();
  await new Promise<void>((concluir, falhar) => {
    const processo = spawn(
      "ffmpeg",
      ["-nostdin", "-n", "-loglevel", "error", ...args],
      {
        cwd,
        signal: sinal,
        stdio: ["ignore", "ignore", "inherit"],
      },
    );
    let erro: Error | undefined;
    processo.once("error", (causa) => {
      erro = causa;
    });
    processo.once("close", (codigo, motivo) => {
      if (erro !== undefined) falhar(erro);
      else if (codigo === 0) concluir();
      else
        falhar(new Error(`ffmpeg terminou: código ${codigo}, sinal ${motivo}`));
    });
  });
  verificarPrazo();
};

const destino = resolve(saida);
if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
const preparacao = await mkdtemp(join(tmpdir(), `.${basename(destino)}-`));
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
    falas.push({
      texto: slide.narracao,
      caminho,
      arquivo: await readFile(caminho, { signal: sinal }),
    });
  }
  const narracao = prepararNarracao(falas);
  const pastaAula = join(trabalho, aula.slug);
  await mkdir(pastaAula);
  const pcm = join(pastaAula, "audio.pcm");
  await writeFile(pcm, narracao.pcm, { signal: sinal });
  const filtros = [
    `drawbox=x=96:y=600:w=${1280 - 192}:h=6:color=0x2c2d3d:t=fill`,
  ];
  for (const [indice, intervalo] of narracao.intervalos.entries()) {
    const slide = roteiro.slides[indice];
    if (slide === undefined) throw new Error(`${aula.slug}: slide ausente`);
    const nomeFala = `${aula.slug}/fala-${indice}.txt`;
    const nomeRotulo = `${aula.slug}/rotulo-${indice}.txt`;
    await writeFile(join(trabalho, nomeFala), slide.titulo, {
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
    filtros.push(
      `drawbox=x=96:y=600:w=${barra}:h=6:color=${corDoPilar[aula.pilar]}:t=fill:${ativo}`,
      `drawtext=fontfile=fonte.ttf:textfile=${nomeRotulo}:fontcolor=${corDoPilar[aula.pilar]}:fontsize=24:x=96:y=96:expansion=none:${ativo}`,
      `drawtext=fontfile=fonte.ttf:textfile=${nomeFala}:fontcolor=0xffffff:fontsize=42:line_spacing=14:x=96:y=150+(430-text_h)/2:expansion=none:${ativo}`,
    );
  }
  const ultimo = narracao.intervalos.at(-1);
  if (ultimo === undefined) throw new Error(`${aula.slug}: roteiro vazio`);
  await ffmpeg(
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
      join(lote, `${aula.slug}.mp4`),
    ],
    trabalho,
  );
  await writeFile(join(lote, `${aula.slug}.vtt`), narracao.vtt, {
    signal: sinal,
  });
  console.log(
    `${aula.slug}: ${roteiro.slides.length} falas, ${narracao.amostras} amostras`,
  );
}
verificarPrazo();
if (slugs.size === 0) throw new Error("Acervo sem aulas em vídeo");
if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
verificarPrazo();
publicando = true;
await rename(lote, destino);
console.log(`Lote publicado: ${destino}`);
