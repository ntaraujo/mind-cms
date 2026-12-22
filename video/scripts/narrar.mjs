// Gera a narração de cada cena com a API do ElevenLabs.
//
// Uso:
//   npm run narrar -- --seco          # só conta os caracteres; não chama a API
//   ELEVENLABS_API_KEY=... npm run narrar
//   ELEVENLABS_API_KEY=... npm run narrar -- aluna-tutor   # refaz só estas cenas
//
// A chave fica só na variável de ambiente, nunca em arquivo. Uma cena que já
// tem áudio em assets/narracao/ é pulada, para não gastar crédito duas vezes;
// passe o id da cena para refazê-la. Para no primeiro erro da API.
//
// Variáveis opcionais:
//   ELEVENLABS_VOICE_ID  voz (padrão: EXAVITQu4vr4xnSDxMaL, uma voz pronta
//                        da biblioteca que fala português no modelo multilíngue)
//   ELEVENLABS_MODEL_ID  modelo (padrão: eleven_multilingual_v2)
//
// Cada cena vira assets/narracao/<id>.mp3 e <id>.json, com o tempo de cada
// caractere, que a montagem usa para sincronizar as legendas.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const roteiro = JSON.parse(readFileSync(join(raiz, "roteiro.json"), "utf8"));
const destino = join(raiz, "assets", "narracao");
const argumentos = process.argv.slice(2);
const seco = argumentos.includes("--seco");
const refazer = argumentos.filter((a) => !a.startsWith("--"));

const desconhecidas = refazer.filter((id) => !roteiro.cenas.some((c) => c.id === id));
if (desconhecidas.length) {
  console.error(`Cenas que não existem no roteiro: ${desconhecidas.join(", ")}`);
  process.exit(1);
}

const voz = process.env.ELEVENLABS_VOICE_ID ?? "EXAVITQu4vr4xnSDxMaL";
const modelo = process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2";

mkdirSync(destino, { recursive: true });

const pendentes = roteiro.cenas.filter((cena, i) => {
  if (refazer.length) return refazer.includes(cena.id);
  return !existsSync(join(destino, `${cena.id}.mp3`));
});
const caracteres = (lista) => lista.reduce((s, c) => s + [...c.narracao].length, 0);

console.log(`Roteiro: ${roteiro.cenas.length} cenas, ${caracteres(roteiro.cenas)} caracteres.`);
console.log(`A gerar agora: ${pendentes.length} cenas, ${caracteres(pendentes)} caracteres.`);
console.log(`Voz ${voz}, modelo ${modelo}.`);
if (seco || pendentes.length === 0) process.exit(0);

const chave = process.env.ELEVENLABS_API_KEY;
if (!chave) {
  console.error("Defina ELEVENLABS_API_KEY no ambiente para gerar a narração.");
  process.exit(1);
}

for (const cena of pendentes) {
  const i = roteiro.cenas.indexOf(cena);
  const resposta = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voz}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": chave, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: cena.narracao,
        model_id: modelo,
        previous_text: roteiro.cenas[i - 1]?.narracao,
        next_text: roteiro.cenas[i + 1]?.narracao,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true },
      }),
    },
  );
  if (!resposta.ok) {
    // A resposta de erro da API não traz a chave; só o motivo.
    console.error(`Falhou em ${cena.id}: HTTP ${resposta.status} ${(await resposta.text()).slice(0, 400)}`);
    process.exit(1);
  }
  const corpo = await resposta.json();
  const mp3 = join(destino, `${cena.id}.mp3`);
  writeFileSync(`${mp3}.parcial`, Buffer.from(corpo.audio_base64, "base64"));
  writeFileSync(
    join(destino, `${cena.id}.json`),
    JSON.stringify({ texto: cena.narracao, voz, modelo, alinhamento: corpo.alignment }, null, 1),
  );
  renameSync(`${mp3}.parcial`, mp3);
  console.log(`narrada ${cena.id} (${[...cena.narracao].length} caracteres)`);
}
console.log(`Narração em ${destino}`);
