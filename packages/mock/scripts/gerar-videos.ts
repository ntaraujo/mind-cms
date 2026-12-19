/**
 * Gera os vídeos fictícios das aulas de vídeo: um slide por fala do roteiro,
 * com a legenda (WebVTT) no mesmo tempo. Uso:
 *
 *   bun packages/mock/scripts/gerar-videos.ts <fonte.ttf> <pasta de saída>
 *
 * A fonte não fica no repositório (a licença da Satoshi não permite
 * redistribuir o arquivo); o vídeo gerado só usa a fonte para desenhar.
 */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Pilar } from "@mind/contrato";

import { SEGUNDOS_POR_FALA, roteirosDeVideo } from "../src/dados/catalogo";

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

for (const video of roteirosDeVideo()) {
  const trabalho = await mkdtemp(join(tmpdir(), `video-${video.cursoSlug}-`));
  const partes: string[] = [];
  const legendas: string[] = ["WEBVTT", ""];
  const total = video.roteiro.length;

  for (const [indice, fala] of video.roteiro.entries()) {
    const textoFala = join(trabalho, `fala-${indice}.txt`);
    const textoRotulo = join(trabalho, `rotulo-${indice}.txt`);
    await writeFile(textoFala, quebrar(fala, 34));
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
        `drawtext=fontfile=${fonte}:textfile=${textoFala}:fontcolor=0xffffff:fontsize=54:line_spacing=18:x=96:y=(h-text_h)/2`,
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
    join(saida, `${video.cursoSlug}.mp4`),
  ]);
  await writeFile(join(saida, `${video.cursoSlug}.vtt`), legendas.join("\n"));
  await rm(trabalho, { recursive: true });
  console.log(`${video.cursoSlug}: ${total} falas`);
}
