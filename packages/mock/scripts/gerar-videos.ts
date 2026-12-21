/**
 * Gera os vídeos das aulas em vídeo do conteúdo da #5: um slide por frase
 * do texto de "Aprender", com a legenda (WebVTT) no mesmo tempo. Uso:
 *
 *   bun packages/mock/scripts/gerar-videos.ts <fonte.ttf> <pasta de saída>
 *
 * Nem a fonte nem os vídeos ficam no repositório: a licença da Satoshi não
 * permite redistribuir o arquivo, e os vídeos se refazem com este comando.
 */
import { readdirSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Pilar } from "@mind/contrato";

import { exigir, lerDocumento } from "../src/dados/markdown";
import { roteiroDe } from "../src/dados/roteiro";

const pastaConteudo = new URL("../../seed/conteudo/", import.meta.url);
const SEGUNDOS_POR_FALA = 7;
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
      const aprender = exigir(
        arquivo,
        "a seção Aprender",
        documento.secoes.get("Aprender"),
      );
      return {
        slug: arquivo.replace(/\.md$/, "").replace(`${curso.pilar}-`, ""),
        roteiro: tipo === "vídeo" ? roteiroDe(aprender) : [],
        pilar: curso.pilar,
        cursoTitulo: curso.titulo,
      };
    }),
);

const [fonte, saida] = Bun.argv.slice(2);
if (fonte === undefined || saida === undefined) {
  throw new Error("Uso: gerar-videos.ts <fonte.ttf> <pasta de saída>");
}

const corDoPilar: Record<Pilar, string> = {
  flow: "0xff7057",
  focus: "0x9843ff",
  mastery: "0x68ee95",
};

const quebrar = (texto: string, largura: number): string => {
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of texto.split(" ")) {
    if (atual.length > 0 && atual.length + palavra.length + 1 > largura) {
      linhas.push(atual);
      atual = palavra;
    } else {
      atual = atual.length === 0 ? palavra : `${atual} ${palavra}`;
    }
  }
  linhas.push(atual);
  return linhas.join("\n");
};

const tempoVtt = (segundos: number): string => {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `00:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.000`;
};

const ffmpeg = async (args: readonly string[]): Promise<void> => {
  const processo = Bun.spawn(["ffmpeg", "-y", "-loglevel", "error", ...args], {
    stderr: "inherit",
  });
  const codigo = await processo.exited;
  if (codigo !== 0) throw new Error(`ffmpeg terminou com código ${codigo}`);
};

await mkdir(saida, { recursive: true });

for (const aula of aulas) {
  if (aula.roteiro.length === 0) continue;
  const video = aula;
  const trabalho = await mkdtemp(join(tmpdir(), `video-${aula.slug}-`));
  const partes: string[] = [];
  const legendas: string[] = ["WEBVTT", ""];
  const total = video.roteiro.length;

  for (const [indice, fala] of video.roteiro.entries()) {
    const textoFala = join(trabalho, `fala-${indice}.txt`);
    const textoRotulo = join(trabalho, `rotulo-${indice}.txt`);
    await writeFile(textoFala, quebrar(fala, 44));
    await writeFile(
      textoRotulo,
      `${video.cursoTitulo.toUpperCase()}  ·  ${indice + 1}/${total}`,
    );
    const parte = join(trabalho, `parte-${indice}.mp4`);
    const barra = Math.round((1280 - 192) * ((indice + 1) / total));
    await ffmpeg([
      "-f",
      "lavfi",
      "-i",
      `color=c=0x13131a:s=1280x720:d=${SEGUNDOS_POR_FALA}:r=5`,
      "-vf",
      [
        `drawbox=x=96:y=600:w=${1280 - 192}:h=6:color=0x2c2d3d:t=fill`,
        `drawbox=x=96:y=600:w=${barra}:h=6:color=${corDoPilar[video.pilar]}:t=fill`,
        `drawtext=fontfile=${fonte}:textfile=${textoRotulo}:fontcolor=${corDoPilar[video.pilar]}:fontsize=24:x=96:y=96`,
        `drawtext=fontfile=${fonte}:textfile=${textoFala}:fontcolor=0xffffff:fontsize=42:line_spacing=14:x=96:y=150+(430-text_h)/2`,
      ].join(","),
      "-c:v",
      "libx264",
      "-tune",
      "stillimage",
      "-pix_fmt",
      "yuv420p",
      parte,
    ]);
    partes.push(`file '${parte}'`);
    legendas.push(
      `${tempoVtt(indice * SEGUNDOS_POR_FALA)} --> ${tempoVtt((indice + 1) * SEGUNDOS_POR_FALA)}`,
      fala,
      "",
    );
  }

  const lista = join(trabalho, "lista.txt");
  await writeFile(lista, partes.join("\n"));
  await ffmpeg([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    lista,
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    join(saida, `${aula.slug}.mp4`),
  ]);
  await writeFile(join(saida, `${aula.slug}.vtt`), legendas.join("\n"));
  await rm(trabalho, { recursive: true });
  console.log(`${aula.slug}: ${total} falas`);
}
