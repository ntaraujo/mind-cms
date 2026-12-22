// Compõe a trilha original do anúncio: eletrônica leve a 120 bpm, sintetizada
// aqui mesmo, sem amostras de terceiros. Como cada nota é gerada pelo código,
// a grade de batidas é exata e o anúncio corta em cima dela.
//
// Uso: npm run musica
// Saída: anuncio/assets/musica.wav e anuncio/assets/batidas.json
//
// Estrutura, em compassos de 4 tempos (2 s cada):
//   0–3   abertura: acordes e arpejo, sem bateria
//   4–5   subida: caixa acelerando e ruído que sobe
//   6–21  queda 1 (quem aprende): bateria completa, baixo e arpejo
//   22–23 respiro e subida (virada para a empresa)
//   24–31 groove (empresa)
//   32–33 respiro e subida (virada para quem cria)
//   34–41 queda 2 (quem cria)
//   42–44 saída: sem bateria
//   45    acento final, onde entra o nome Trilhas
//   46–47 cauda

import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "anuncio");
const TAXA = 44100;
const BPM = 120;
const TEMPO = 60 / BPM;
const COMPASSO = TEMPO * 4;
const COMPASSOS = 48;
const DURACAO = COMPASSOS * COMPASSO;
const N = Math.ceil(DURACAO * TAXA);

const esq = new Float32Array(N);
const dir = new Float32Array(N);
const envio = new Float32Array(N); // envio mono para o reverb
const ducking = new Float32Array(N).fill(1); // o bumbo abaixa baixo e acordes

// Ruído determinístico (mulberry32), para o arquivo sair igual a cada execução.
let semente = 0x7a11;
const ruido = () => {
  semente = (semente + 0x6d2b79f5) | 0;
  let t = semente;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
};

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const amostra = (s) => Math.round(s * TAXA);
const compasso = (c, tempo = 0) => c * COMPASSO + tempo * TEMPO;

const somar = (i, l, r, rev = 0) => {
  if (i < 0 || i >= N) return;
  esq[i] += l;
  dir[i] += r;
  envio[i] += (l + r) * 0.5 * rev;
};

// Filtro passa-baixas de um polo.
const passaBaixa = (corte) => {
  const a = Math.exp((-2 * Math.PI * corte) / TAXA);
  let y = 0;
  return (x) => (y = (1 - a) * x + a * y);
};

// Biquad passa-faixa (RBJ).
const passaFaixa = (f, q) => {
  const w = (2 * Math.PI * f) / TAXA;
  const al = Math.sin(w) / (2 * q);
  const b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
};

const passaAlta = (corte) => {
  const lp = passaBaixa(corte);
  return (x) => x - lp(x);
};

// ---- Instrumentos ----------------------------------------------------------

const bumbo = (t, vol = 1) => {
  const i0 = amostra(t);
  const dur = 0.42;
  let fase = 0;
  for (let k = 0; k < dur * TAXA; k++) {
    const s = k / TAXA;
    const f = 44 + 110 * Math.exp(-s * 38);
    fase += (2 * Math.PI * f) / TAXA;
    const amp = Math.exp(-s * 7.5) * vol;
    const clique = k < 90 ? ruido() * (1 - k / 90) * 0.25 * vol : 0;
    const v = Math.tanh(Math.sin(fase) * 1.6) * amp * 0.9 + clique;
    somar(i0 + k, v, v);
  }
  // Abaixa o resto da mistura por 220 ms depois de cada bumbo.
  for (let k = 0; k < 0.24 * TAXA; k++) {
    const s = k / TAXA;
    const g = 0.35 + 0.65 * Math.min(1, s / 0.22);
    const i = i0 + k;
    if (i < N) ducking[i] = Math.min(ducking[i], g);
  }
};

const palma = (t, vol = 1) => {
  const i0 = amostra(t);
  const bp = passaFaixa(1300, 0.9);
  for (let k = 0; k < 0.3 * TAXA; k++) {
    const s = k / TAXA;
    // Três batidas rápidas e uma cauda, como uma palma.
    const env = (s < 0.03 ? Math.exp(-((s % 0.01) * 300)) : 0) + Math.exp(-s * 16) * 0.7;
    const v = bp(ruido()) * env * vol * 0.7;
    somar(i0 + k, v * 0.95, v * 1.05, 0.35);
  }
};

const caixa = (t, vol = 1) => {
  const i0 = amostra(t);
  const bp = passaFaixa(1800, 0.7);
  let fase = 0;
  for (let k = 0; k < 0.16 * TAXA; k++) {
    const s = k / TAXA;
    fase += (2 * Math.PI * 190) / TAXA;
    const v = (bp(ruido()) * 0.8 + Math.sin(fase) * 0.25) * Math.exp(-s * 26) * vol * 0.6;
    somar(i0 + k, v, v, 0.2);
  }
};

const chimbal = (t, vol = 1, aberto = false, pan = 0.15) => {
  const i0 = amostra(t);
  const hp = passaAlta(7000);
  const dur = aberto ? 0.26 : 0.05;
  for (let k = 0; k < dur * TAXA; k++) {
    const s = k / TAXA;
    const v = hp(ruido()) * Math.exp(-s * (aberto ? 11 : 70)) * vol * 0.32;
    somar(i0 + k, v * (1 - pan), v * (1 + pan), 0.08);
  }
};

const prato = (t, vol = 1) => {
  const i0 = amostra(t);
  const hpL = passaAlta(4500);
  const hpR = passaAlta(4500);
  for (let k = 0; k < 2.4 * TAXA; k++) {
    const s = k / TAXA;
    const env = Math.exp(-s * 1.9) * vol * 0.22;
    somar(i0 + k, hpL(ruido()) * env, hpR(ruido()) * env, 0.3);
  }
};

const impacto = (t, vol = 1) => {
  const i0 = amostra(t);
  let fase = 0;
  const lp = passaBaixa(900);
  for (let k = 0; k < 3 * TAXA; k++) {
    const s = k / TAXA;
    const f = 32 + 60 * Math.exp(-s * 6);
    fase += (2 * Math.PI * f) / TAXA;
    const v = (Math.sin(fase) * Math.exp(-s * 1.6) * 0.8 + lp(ruido()) * Math.exp(-s * 3) * 0.35) * vol;
    somar(i0 + k, v, v, 0.5);
  }
  prato(t, vol);
};

const subida = (inicio, fim, vol = 1) => {
  const i0 = amostra(inicio);
  const n = amostra(fim) - i0;
  for (let k = 0; k < n; k++) {
    const p = k / n;
    // A faixa do filtro sobe de 400 Hz a 9 kHz ao longo da subida.
    const v = ruido() * Math.pow(p, 2.2) * vol * 0.22;
    const pan = Math.sin(p * Math.PI * 6) * 0.3;
    somar(i0 + k, v * (1 - pan) * (0.3 + 0.7 * p), v * (1 + pan) * (0.3 + 0.7 * p), 0.4);
  }
};

// Sintetizador com dente de serra suavizado (polyBLEP).
const serra = () => {
  let fase = Math.random() === 2 ? 0 : 0;
  return (f) => {
    const dt = f / TAXA;
    fase += dt;
    if (fase >= 1) fase -= 1;
    let v = 2 * fase - 1;
    if (fase < dt) {
      const x = fase / dt;
      v -= x + x - x * x - 1;
    } else if (fase > 1 - dt) {
      const x = (fase - 1) / dt;
      v -= x * x + x + x + 1;
    }
    return v;
  };
};

const nota = (t, dur, midi, { vol = 0.2, ataque = 0.005, saida = 0.15, corte = 2000, corteFim = corte, vozes = 1, desafinar = 0.12, pan = 0, rev = 0.2, duck = true } = {}) => {
  const i0 = amostra(t);
  const n = amostra(dur + saida);
  const osc = Array.from({ length: vozes }, () => serra());
  const lp1 = passaBaixa(corte);
  const lp2 = passaBaixa(corte);
  const lp3 = passaBaixa(corte * 1.5);
  const f0 = hz(midi);
  let c1 = lp1, c2 = lp2;
  for (let k = 0; k < n; k++) {
    const s = k / TAXA;
    if (corte !== corteFim && k % 64 === 0) {
      const p = Math.min(1, s / dur);
      const c = corte + (corteFim - corte) * p;
      c1 = passaBaixa(c);
      c2 = passaBaixa(c);
    }
    let x = 0;
    for (let v = 0; v < vozes; v++) {
      const d = vozes === 1 ? 0 : (v / (vozes - 1) - 0.5) * desafinar;
      x += osc[v](f0 * Math.pow(2, d / 12));
    }
    x /= Math.sqrt(vozes);
    const env = s < ataque ? s / ataque : s < dur ? 1 : Math.max(0, 1 - (s - dur) / saida);
    const y = lp3(c2(c1(x))) * env * vol;
    const i = i0 + k;
    if (i >= N) break;
    const g = duck ? ducking[i] : 1;
    somar(i, y * (1 - pan) * g, y * (1 + pan) * g, rev);
  }
};

const pluck = (t, midi, vol = 0.12, pan = 0) => {
  const i0 = amostra(t);
  const o = serra();
  const lp = passaBaixa(3200);
  const lp2 = passaBaixa(2600);
  const f = hz(midi);
  for (let k = 0; k < 0.45 * TAXA; k++) {
    const s = k / TAXA;
    const env = Math.exp(-s * 9);
    const y = lp2(lp(o(f) * (0.6 + 0.4 * Math.exp(-s * 30)))) * env * vol;
    const i = i0 + k;
    if (i >= N) break;
    somar(i, y * (1 - pan) * ducking[i], y * (1 + pan) * ducking[i], 0.45);
    // Eco em três semicolcheias, do outro lado.
    const eco = i + amostra(TEMPO * 0.75);
    if (eco < N) somar(eco, y * 0.35 * (1 + pan), y * 0.35 * (1 - pan), 0.3);
  }
};

// ---- Harmonia --------------------------------------------------------------
// Fmaj7, C, G, Am7: quente e para cima.
const acordes = [
  { baixo: 41, notas: [53, 57, 60, 64] },
  { baixo: 36, notas: [52, 55, 60, 64] },
  { baixo: 43, notas: [50, 55, 59, 62] },
  { baixo: 45, notas: [52, 55, 57, 60] },
];
const acordeDe = (c) => acordes[c % 4];

const pad = (c, vol = 0.07, corte = 1400, corteFim = corte) => {
  const a = acordeDe(c);
  for (const [i, m] of a.notas.entries()) {
    nota(compasso(c), COMPASSO - 0.05, m, { vol, ataque: 0.35, saida: 0.9, corte, corteFim, vozes: 3, desafinar: 0.18, pan: (i - 1.5) * 0.25, rev: 0.6 });
  }
};

const arpejo = (c, vol = 0.1, densidade = 4) => {
  const a = acordeDe(c);
  const seq = [a.notas[0] + 12, a.notas[2] + 12, a.notas[1] + 12, a.notas[3] + 12, a.notas[2] + 24, a.notas[1] + 12, a.notas[3] + 12, a.notas[2] + 12];
  const passo = 4 / (densidade * 4);
  for (let k = 0; k < densidade * 4; k++) {
    pluck(compasso(c, k * passo), seq[k % seq.length], vol, k % 2 ? 0.35 : -0.35);
  }
};

const baixo = (c, vol = 0.16) => {
  const a = acordeDe(c);
  for (let k = 0; k < 4; k++) {
    // Baixo no contratempo, o clássico de house leve.
    nota(compasso(c, k + 0.5), TEMPO * 0.42, a.baixo, { vol, ataque: 0.004, saida: 0.04, corte: 520, vozes: 2, desafinar: 0.08, rev: 0 });
    nota(compasso(c, k + 0.5), TEMPO * 0.42, a.baixo - 12, { vol: vol * 0.7, ataque: 0.004, saida: 0.04, corte: 180, rev: 0 });
  }
};

const bateriaCompleta = (c, { abertos = false } = {}) => {
  for (let k = 0; k < 4; k++) {
    bumbo(compasso(c, k));
    chimbal(compasso(c, k + 0.5), 0.9, abertos && k % 2 === 1);
    chimbal(compasso(c, k + 0.25), 0.35);
    chimbal(compasso(c, k + 0.75), 0.4);
  }
  palma(compasso(c, 1));
  palma(compasso(c, 3));
};

const rufar = (c) => {
  for (let k = 0; k < 8; k++) caixa(compasso(c, k * 0.25), 0.25 + 0.04 * k);
  for (let k = 0; k < 16; k++) caixa(compasso(c, 2 + k * 0.125), 0.5 + 0.03 * k);
};

// ---- Arranjo ---------------------------------------------------------------
// Abertura
for (let c = 0; c < 4; c++) {
  pad(c, 0.06, 500 + c * 250, 700 + c * 250);
  if (c >= 2) arpejo(c, 0.05 + 0.02 * (c - 2), 2);
  bumbo(compasso(c), 0.35);
}
// Subida
pad(4, 0.06, 1400, 2200);
pad(5, 0.06, 2200, 3400);
arpejo(4, 0.08, 4);
arpejo(5, 0.09, 4);
for (let k = 0; k < 4; k++) bumbo(compasso(4, k), 0.6);
rufar(5);
subida(compasso(4), compasso(6), 1);

const queda = (de, ate, { abertos = false, padVol = 0.05 } = {}) => {
  impacto(compasso(de), 0.7);
  for (let c = de; c < ate; c++) {
    bateriaCompleta(c, { abertos });
    baixo(c);
    arpejo(c, 0.085, 4);
    pad(c, padVol, 1600);
    if ((c - de) % 8 === 0 && c !== de) prato(compasso(c), 0.8);
  }
};

const respiro = (c) => {
  pad(c, 0.065, 900, 1800);
  pad(c + 1, 0.065, 1800, 3200);
  arpejo(c, 0.07, 2);
  arpejo(c + 1, 0.08, 4);
  rufar(c + 1);
  subida(compasso(c), compasso(c + 2), 0.9);
};

queda(6, 22);
respiro(22);
// Groove da empresa: sem palma nos primeiros quatro, mais leve.
impacto(compasso(24), 0.6);
for (let c = 24; c < 32; c++) {
  for (let k = 0; k < 4; k++) {
    bumbo(compasso(c, k), 0.9);
    chimbal(compasso(c, k + 0.5), 0.8);
  }
  if (c >= 28) {
    palma(compasso(c, 1), 0.8);
    palma(compasso(c, 3), 0.8);
  }
  baixo(c, 0.15);
  arpejo(c, 0.07, c >= 28 ? 4 : 2);
  pad(c, 0.05, 1300);
}
respiro(32);
queda(34, 42, { abertos: true, padVol: 0.055 });
// Saída
for (let c = 42; c < 45; c++) {
  pad(c, 0.065, 1800 - (c - 42) * 300);
  arpejo(c, 0.07 - (c - 42) * 0.015, 2);
}
subida(compasso(44), compasso(45), 0.5);
// Acento final
impacto(compasso(45), 1);
bumbo(compasso(45), 1.1);
for (const [i, m] of [...acordes[1].notas, 48, 67].entries()) {
  nota(compasso(45), COMPASSO * 1.6, m, { vol: 0.07, ataque: 0.01, saida: 1.8, corte: 3000, corteFim: 900, vozes: 3, pan: (i - 2.5) * 0.2, rev: 0.7, duck: false });
}

// ---- Reverb (Schroeder) e mixagem --------------------------------------------
const reverb = (entrada, atrasos, ganho) => {
  const saida = new Float32Array(N);
  for (const d of atrasos) {
    const buf = new Float32Array(d);
    let p = 0;
    let lp = 0;
    for (let i = 0; i < N; i++) {
      const y = buf[p];
      lp = y * 0.6 + lp * 0.4;
      buf[p] = entrada[i] + lp * ganho;
      saida[i] += y;
      p = (p + 1) % d;
    }
  }
  for (const d of [225, 556]) {
    const buf = new Float32Array(d);
    let p = 0;
    for (let i = 0; i < N; i++) {
      const b = buf[p];
      const y = -saida[i] + b;
      buf[p] = saida[i] + b * 0.5;
      saida[i] = y;
      p = (p + 1) % d;
    }
  }
  return saida;
};
const revL = reverb(envio, [1557, 1617, 1491, 1422], 0.82);
const revR = reverb(envio, [1277, 1356, 1188, 1116], 0.82);

// Mistura linear, depois um limitador suave só acima de 0,8.
let pico = 0;
for (let i = 0; i < N; i++) {
  esq[i] += revL[i] * 0.12;
  dir[i] += revR[i] * 0.12;
  pico = Math.max(pico, Math.abs(esq[i]), Math.abs(dir[i]));
}
const ganho = 1.15 / pico;
const limitar = (x) => {
  const a = Math.abs(x);
  return a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2));
};
pico = 0;
for (let i = 0; i < N; i++) {
  esq[i] = limitar(esq[i] * ganho);
  dir[i] = limitar(dir[i] * ganho);
  pico = Math.max(pico, Math.abs(esq[i]), Math.abs(dir[i]));
}
// Fade de saída nos últimos 3 segundos.
const fade = amostra(3);
for (let k = 0; k < fade; k++) {
  const g = 1 - k / fade;
  esq[N - fade + k] *= g;
  dir[N - fade + k] *= g;
}

const escala = 0.89 / pico;
const pcm = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  pcm.writeInt16LE(Math.round(esq[i] * escala * 32767), i * 4);
  pcm.writeInt16LE(Math.round(dir[i] * escala * 32767), i * 4 + 2);
}
const cabecalho = Buffer.alloc(44);
cabecalho.write("RIFF", 0);
cabecalho.writeUInt32LE(36 + pcm.length, 4);
cabecalho.write("WAVE", 8);
cabecalho.write("fmt ", 12);
cabecalho.writeUInt32LE(16, 16);
cabecalho.writeUInt16LE(1, 20);
cabecalho.writeUInt16LE(2, 22);
cabecalho.writeUInt32LE(TAXA, 24);
cabecalho.writeUInt32LE(TAXA * 4, 28);
cabecalho.writeUInt16LE(4, 32);
cabecalho.writeUInt16LE(16, 34);
cabecalho.write("data", 36);
cabecalho.writeUInt32LE(pcm.length, 40);

mkdirSync(join(raiz, "assets"), { recursive: true });
const wav = join(raiz, "assets", "musica.wav");
writeFileSync(`${wav}.parcial`, Buffer.concat([cabecalho, pcm]));
renameSync(`${wav}.parcial`, wav);
writeFileSync(
  join(raiz, "assets", "batidas.json"),
  JSON.stringify({ origem: "musica.mjs", bpm: BPM, inicio: 0, duracao: Number(DURACAO.toFixed(3)) }, null, 1),
);
// Confere a duração com o FFprobe, que a montagem também usa.
const medida = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav]).toString().trim();
console.log(`Trilha em ${wav}: ${medida} s, ${BPM} bpm.`);
