// Monta a composição HyperFrames a partir do roteiro, das gravações e da
// narração (quando existir).
//
// Uso: npm run montar
//
// Entradas:
//   roteiro.json
//   assets/gravacoes/<id>.mp4   gravações de tela (npm run gravar)
//   assets/narracao/<id>.mp3    narração opcional (npm run narrar), com o
//   assets/narracao/<id>.json   tempo de cada caractere para as legendas
//
// Saídas (geradas; não vão para o git):
//   index.html, compositions/*.html   a composição que o HyperFrames renderiza
//   assets/cenas/<id>.mp4             cada gravação cortada ou estendida
//                                     (último quadro parado) até a duração da cena
//   assets/linha-do-tempo.json        início e duração de cada cena
//
// Sem narração, a duração de cada cena vem da estimativa de fala do roteiro
// e as legendas se distribuem pelo número de caracteres.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const roteiro = JSON.parse(readFileSync(join(raiz, "roteiro.json"), "utf8"));
const LARGURA = 1920;
const ALTURA = 1080;
const ENTRADA_VOZ = 0.35; // a voz começa um pouco depois do corte
const SAIDA_VOZ = 0.55; // respiro depois da última palavra

const perfis = {
  aluna: { nome: "Marina", papel: "aluna", cor: "#ff7057" },
  admin: { nome: "Renata", papel: "admin da empresa", cor: "#9843ff" },
  plataforma: { nome: "Laura", papel: "equipe da plataforma", cor: "#68ee95" },
};

const duracaoMidia = (arquivo) =>
  Number(
    execFileSync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arquivo,
    ]).toString().trim(),
  );

const escapar = (t) =>
  t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const n = (x) => Number(x.toFixed(3));

/** Palavras com início e fim, pelo alinhamento do ElevenLabs ou pela estimativa. */
const palavrasDaCena = (cena, narracao, duracaoFala) => {
  const texto = cena.narracao;
  const palavras = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(texto))) palavras.push({ texto: m[0], de: m.index, ate: m.index + m[0].length });
  if (narracao?.alinhamento && narracao.texto === texto) {
    const { characters, character_start_times_seconds: ini, character_end_times_seconds: fim } =
      narracao.alinhamento;
    // O alinhamento é por caractere do texto original; reconstrói os índices.
    const indices = [];
    let pos = 0;
    for (let i = 0; i < characters.length; i++) {
      indices.push(pos);
      pos += characters[i].length;
    }
    const tempo = (offset, lista) => {
      let k = indices.findIndex((p) => p >= offset);
      if (k < 0) k = indices.length - 1;
      return lista[k];
    };
    return palavras.map((p) => ({ ...p, inicio: tempo(p.de, ini), fim: tempo(p.ate - 1, fim) }));
  }
  const total = [...texto].length;
  return palavras.map((p) => ({
    ...p,
    inicio: (p.de / total) * duracaoFala,
    fim: (p.ate / total) * duracaoFala,
  }));
};

/** Junta palavras em legendas de até ~64 caracteres, quebrando na pontuação. */
const gruposDeLegenda = (palavras) => {
  const grupos = [];
  let atual = [];
  const fechar = () => {
    if (atual.length) grupos.push(atual);
    atual = [];
  };
  for (const p of palavras) {
    const tamanho = atual.reduce((s, q) => s + q.texto.length + 1, 0);
    if (tamanho + p.texto.length > 64) fechar();
    atual.push(p);
    const tam = tamanho + p.texto.length;
    if (/[.!?:;]["”]?$/.test(p.texto) && tam > 18) fechar();
    else if (/,$/.test(p.texto) && tam > 38) fechar();
  }
  fechar();
  return grupos.map((g) => ({
    texto: g.map((p) => p.texto).join(" "),
    inicio: g[0].inicio,
    fim: g[g.length - 1].fim,
  }));
};

// 1. Durações, a partir da narração ou da estimativa.
let cursor = 0;
const cenas = roteiro.cenas.map((cena) => {
  const mp3 = join(raiz, "assets", "narracao", `${cena.id}.mp3`);
  const json = join(raiz, "assets", "narracao", `${cena.id}.json`);
  const temVoz = existsSync(mp3);
  const narracao = temVoz && existsSync(json) ? JSON.parse(readFileSync(json, "utf8")) : null;
  const fala = temVoz
    ? duracaoMidia(mp3)
    : [...cena.narracao].length / roteiro.caracteresPorSegundo;
  const duracao = n(ENTRADA_VOZ + fala + (temVoz ? SAIDA_VOZ : roteiro.folgaSegundos));
  const grupos = gruposDeLegenda(palavrasDaCena(cena, narracao, fala));
  // Cada legenda fica ao menos 0,8 s e emenda na próxima quando a pausa é curta.
  const legendas = grupos.map((g, i) => {
    const proxima = grupos[i + 1];
    let fim = Math.max(g.fim, g.inicio + 0.8);
    if (proxima && proxima.inicio - fim < 0.6) fim = proxima.inicio - 0.02;
    return { texto: g.texto, inicio: n(cursor + ENTRADA_VOZ + g.inicio), fim: n(cursor + ENTRADA_VOZ + fim) };
  });
  const item = { ...cena, inicio: n(cursor), duracao, temVoz, fala: n(fala), legendas };
  cursor += duracao;
  return item;
});
const total = n(cursor);

// 2. Gravações no tamanho exato de cada cena.
const pastaCenas = join(raiz, "assets", "cenas");
mkdirSync(pastaCenas, { recursive: true });
const faltando = [];
for (const cena of cenas) {
  if (!perfis[cena.perfil]) continue;
  const origem = join(raiz, "assets", "gravacoes", `${cena.id}.mp4`);
  if (!existsSync(origem)) {
    faltando.push(cena.id);
    continue;
  }
  const saida = join(pastaCenas, `${cena.id}.mp4`);
  const temporario = `${saida}.parcial.mp4`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", origem,
    "-vf", `tpad=stop_mode=clone:stop_duration=${cena.duracao},fps=30,format=yuv420p`,
    "-t", String(cena.duracao), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
    temporario,
  ]);
  renameSync(temporario, saida);
}
if (faltando.length) {
  console.error(`Faltam gravações de: ${faltando.join(", ")}. Rode npm run gravar.`);
  process.exit(1);
}

// 3. Composição.
const pastaComp = join(raiz, "compositions");
rmSync(pastaComp, { recursive: true, force: true });
mkdirSync(pastaComp, { recursive: true });

const estiloBase = `
    #root { position: absolute; inset: 0; background: #13131a; font-family: Inter, sans-serif; color: #fff; overflow: hidden; }
`;

const cenaDeTela = (cena) => {
  const p = perfis[cena.perfil];
  const id = cena.id;
  return `<template>
  <style>${estiloBase}
    #${id}-quadro { position: absolute; left: 224px; top: 40px; width: 1472px; height: 828px; border-radius: 20px; overflow: hidden; background: #f6f6f9; box-shadow: 0 12px 32px #00000066; }
    #${id}-video { position: absolute; left: 0; top: 0; width: 1472px; height: 828px; object-fit: contain; }
    #${id}-rotulo { position: absolute; left: 224px; top: 890px; display: flex; align-items: center; gap: 14px; font-size: 28px; line-height: 1; }
    #${id}-ponto { width: 14px; height: 14px; border-radius: 50%; background: ${p.cor}; }
    #${id}-pessoa { font-weight: 700; }
    #${id}-tela { color: #b9b9c8; font-weight: 400; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="${LARGURA}" data-height="${ALTURA}">
    <div id="${id}-quadro">
      <video id="${id}-video" class="clip" src="assets/cenas/${id}.mp4" data-start="0" data-duration="${cena.duracao}" data-track-index="0" muted playsinline></video>
    </div>
    <div id="${id}-rotulo">
      <span id="${id}-ponto"></span>
      <span id="${id}-pessoa">${escapar(p.nome)} · ${escapar(p.papel)}</span>
      <span id="${id}-tela">${escapar(cena.rotulo)}</span>
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#${id}-quadro", { opacity: 0, scale: 0.985 }, { opacity: 1, scale: 1, duration: 0.42, ease: "expo.out" }, 0);
    tl.fromTo("#${id}-rotulo", { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.42, ease: "expo.out" }, 0.1);
    tl.to("#${id}-quadro", { opacity: 0, duration: 0.25, ease: "power2.in" }, ${n(cena.duracao - 0.27)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
};

const cartao = (cena) => {
  const id = cena.id;
  const abertura = cena.perfil === "abertura";
  const itens = abertura
    ? Object.values(perfis).map(
        (p) => `<div class="${id}-item"><span style="background:${p.cor}"></span><b>${escapar(p.nome)}</b><i>${escapar(p.papel)}</i></div>`,
      )
    : ["Privacidade de ponta a ponta", "Empresas isoladas", "Tutor que cita a fonte", "API e eventos"].map(
        (t, i) => `<div class="${id}-item"><span style="background:${["#ff7057", "#9843ff", "#68ee95", "#fbf4d0"][i]}"></span><b>${escapar(t)}</b></div>`,
      );
  return `<template>
  <style>${estiloBase}
    #${id}-marca { position: absolute; left: 0; right: 0; top: 300px; text-align: center; font-size: 168px; font-weight: 900; letter-spacing: -0.04em; }
    #${id}-marca em { font-style: normal; color: #ff7057; }
    #${id}-frase { position: absolute; left: 0; right: 0; top: 520px; text-align: center; font-size: 48px; font-weight: 400; color: #d6d6e0; }
    #${id}-lista { position: absolute; left: 0; right: 0; top: 660px; display: flex; justify-content: center; gap: 28px; }
    .${id}-item { display: flex; align-items: center; gap: 14px; padding: 20px 30px; border-radius: 100px; background: #ffffff14; font-size: 28px; }
    .${id}-item span { width: 14px; height: 14px; border-radius: 50%; }
    .${id}-item i { font-style: normal; color: #b9b9c8; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="${LARGURA}" data-height="${ALTURA}">
    <div id="${id}-marca"${abertura ? "" : " data-hold"}>Trilhas<em>.</em></div>
    <div id="${id}-frase">Aprender, aplicar, refletir.</div>
    <div id="${id}-lista">${itens.join("")}</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#${id}-marca", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: "expo.out" }, 0.1);
    tl.fromTo("#${id}-frase", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: "expo.out" }, 0.5);
    tl.fromTo(".${id}-item", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: "expo.out", stagger: 0.25 }, 1.1);
    tl.to("#root", { opacity: ${abertura ? 0 : 1}, duration: 0.3 }, ${n(cena.duracao - 0.32)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
};

for (const cena of cenas) {
  writeFileSync(join(pastaComp, `${cena.id}.html`), perfis[cena.perfil] ? cenaDeTela(cena) : cartao(cena));
}

const legendas = cenas.flatMap((c) => c.legendas);
writeFileSync(
  join(pastaComp, "legendas.html"),
  `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: Inter, sans-serif; }
    .legenda { position: absolute; left: 224px; right: 224px; bottom: 34px; text-align: center; font-size: 38px; line-height: 1.25; font-weight: 700; color: #fff; opacity: 0; visibility: hidden; }
  </style>
  <div id="root" data-composition-id="legendas" data-width="${LARGURA}" data-height="${ALTURA}">
${legendas.map((l, i) => `    <div id="legenda-${i}" class="legenda">${escapar(l.texto)}</div>`).join("\n")}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const legendas = ${JSON.stringify(legendas.map((l) => [l.inicio, l.fim]))};
    legendas.forEach(([inicio, fim], i) => {
      const el = "#legenda-" + i;
      tl.set(el, { visibility: "visible" }, inicio);
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.12 }, inicio);
      tl.to(el, { opacity: 0, duration: 0.1 }, fim - 0.1);
      tl.set(el, { visibility: "hidden" }, fim);
    });
    window.__timelines["legendas"] = tl;
  </script>
</template>
`,
);

const hosts = cenas
  .map(
    (c) =>
      `      <div id="${c.id}" data-composition-id="${c.id}" data-composition-src="compositions/${c.id}.html" data-start="${c.inicio}" data-duration="${c.duracao}" data-track-index="1" data-track-kind="graphics" data-width="${LARGURA}" data-height="${ALTURA}"></div>`,
  )
  .join("\n");
const vozes = cenas
  .filter((c) => c.temVoz)
  .map(
    (c) =>
      `      <audio id="voz-${c.id}" class="clip" src="assets/narracao/${c.id}.mp3" data-start="${n(c.inicio + ENTRADA_VOZ)}" data-duration="${c.fala}" data-track-index="3" data-volume="1"></audio>`,
  )
  .join("\n");

writeFileSync(
  join(raiz, "index.html"),
  `<!doctype html>
<!-- Gerado por scripts/montar.mjs a partir de roteiro.json. Edite o roteiro e rode npm run montar. -->
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${LARGURA}, height=${ALTURA}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${LARGURA}px; height: ${ALTURA}px; overflow: hidden; background: #13131a; }
      #fundo { position: absolute; inset: 0; background: #13131a; }
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${LARGURA}" data-height="${ALTURA}">
      <div id="fundo"></div>
${hosts}
      <div id="legendas" data-composition-id="legendas" data-composition-src="compositions/legendas.html" data-start="0" data-duration="${total}" data-track-index="2" data-track-kind="captions" data-width="${LARGURA}" data-height="${ALTURA}"></div>
${vozes}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`,
);

writeFileSync(
  join(raiz, "assets", "linha-do-tempo.json"),
  JSON.stringify(
    {
      total,
      cenas: cenas.map(({ id, inicio, duracao, temVoz, fala }) => ({ id, inicio, duracao, temVoz, fala })),
    },
    null,
    1,
  ),
);

const comVoz = cenas.filter((c) => c.temVoz).length;
console.log(
  `Composição pronta: ${cenas.length} cenas, ${Math.floor(total / 60)} min ${Math.round(total % 60)} s, ` +
    `${comVoz ? `${comVoz} com narração` : "sem narração (duração estimada, só legendas)"}.`,
);
