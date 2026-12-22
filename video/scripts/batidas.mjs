// Detecta o andamento e a primeira batida de uma faixa, para trocar a trilha
// do anúncio por outra música sem refazer a montagem à mão.
//
// Uso: npm run batidas -- caminho/da/faixa.mp3 [--bpm 120]
//
// Copia a faixa para anuncio/assets/musica.<ext> e grava assets/batidas.json
// com o bpm e o instante da primeira batida. A montagem encaixa cada corte e
// cada frase nessa grade. --bpm força o andamento (se a detecção errar o
// dobro ou a metade) e só procura a primeira batida.

import { execFileSync } from "node:child_process";
import { copyFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "anuncio");
const args = process.argv.slice(2);
const faixa = args.find((a) => !a.startsWith("--") && !/^\d+(\.\d+)?$/.test(a));
const forcado = args.includes("--bpm") ? Number(args[args.indexOf("--bpm") + 1]) : null;
if (!faixa) {
  console.error("Uso: npm run batidas -- caminho/da/faixa.mp3 [--bpm 120]");
  process.exit(1);
}

const TAXA = 11025;
const PASSO = 128;
const bruto = execFileSync("ffmpeg", ["-v", "error", "-i", faixa, "-ac", "1", "-ar", String(TAXA), "-f", "f32le", "-"], {
  maxBuffer: 1 << 30,
});
const pcm = new Float32Array(bruto.buffer, bruto.byteOffset, bruto.length / 4);
const duracao = pcm.length / TAXA;

// Envelope de ataques: aumento da energia em janelas curtas.
const quadros = Math.floor(pcm.length / PASSO);
const ataque = new Float32Array(quadros);
let anterior = 0;
for (let q = 0; q < quadros; q++) {
  let e = 0;
  for (let i = 0; i < PASSO; i++) {
    const x = pcm[q * PASSO + i];
    e += x * x;
  }
  const log = Math.log(1e-9 + e);
  ataque[q] = Math.max(0, log - anterior);
  anterior = log;
}
const porSegundo = TAXA / PASSO;

// Andamento: autocorrelação do envelope entre 70 e 180 bpm, com leve
// preferência pela faixa de 100 a 130.
let bpm = forcado;
if (!bpm) {
  let melhor = -Infinity;
  for (let b = 70; b <= 180; b += 0.25) {
    const atraso = (60 / b) * porSegundo;
    let soma = 0;
    for (let q = 0; q + atraso * 4 < quadros; q += 1) {
      const a = ataque[q];
      soma += a * (interp(q + atraso) + interp(q + 2 * atraso) * 0.5 + interp(q + 4 * atraso) * 0.25);
    }
    const peso = Math.exp(-Math.pow(Math.log2(b / 118), 2) / 0.5);
    if (soma * peso > melhor) {
      melhor = soma * peso;
      bpm = b;
    }
  }
}
function interp(x) {
  const i = Math.floor(x);
  const f = x - i;
  return (ataque[i] ?? 0) * (1 - f) + (ataque[i + 1] ?? 0) * f;
}

// Refino conjunto de andamento e fase: a grade inteira deve cair nos ataques.
// Músicas costumam ter bpm inteiro, então um valor perto de inteiro é arredondado.
const pontuar = (b, fase) => {
  const p = (60 / b) * porSegundo;
  let soma = 0;
  for (let q = fase; q < quadros; q += p) soma += interp(q);
  return soma;
};
const busca = forcado ? [forcado] : Array.from({ length: 201 }, (_, i) => bpm - 1 + i * 0.01);
let inicio = 0;
let melhorFase = -Infinity;
for (const b of busca) {
  const p = (60 / b) * porSegundo;
  for (let fase = 0; fase < p; fase += 0.5) {
    const soma = pontuar(b, fase);
    if (soma > melhorFase) {
      melhorFase = soma;
      bpm = b;
      inicio = fase / porSegundo;
    }
  }
}
if (!forcado && Math.abs(bpm - Math.round(bpm)) < 0.15) bpm = Math.round(bpm);
// O envelope marca o fim do quadro em que a energia subiu; recua meio quadro.
inicio = Math.max(0, inicio - 0.5 / porSegundo);

const destino = join(raiz, "assets", `musica${extname(faixa)}`);
copyFileSync(faixa, destino);
writeFileSync(
  join(raiz, "assets", "batidas.json"),
  JSON.stringify({ origem: faixa, arquivo: `musica${extname(faixa)}`, bpm: Number(bpm.toFixed(2)), inicio: Number(inicio.toFixed(3)), duracao: Number(duracao.toFixed(3)) }, null, 1),
);
const compassos = Math.floor((duracao - inicio) / ((60 / bpm) * 4));
console.log(`${bpm.toFixed(2)} bpm, primeira batida em ${inicio.toFixed(3)} s, ${compassos} compassos inteiros (o anúncio usa 48).`);
if (compassos < 48) console.log("A faixa é curta para os 48 compassos do anúncio: o fim vai ficar sem música.");
