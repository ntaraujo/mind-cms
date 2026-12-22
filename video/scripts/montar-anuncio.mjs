// Monta o anúncio no HyperFrames a partir de anuncio/anuncio.json, dos trechos
// gravados (npm run gravar:anuncio) e da trilha (npm run musica).
//
// Uso: npm run montar:anuncio
//
// Gera em anuncio/: index.html, compositions/*.html, assets/quadros/*.png
// (primeiro e último quadro de cada trecho, usados nas telas dos aparelhos em
// 3D) e assets/fontes/ (Satoshi, baixada da Fontshare se faltar).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "anuncio");
const anuncio = JSON.parse(readFileSync(join(raiz, "anuncio.json"), "utf8"));
const batidas = JSON.parse(readFileSync(join(raiz, "assets", "batidas.json"), "utf8"));
const W = 1920;
const H = 1080;
const COMPASSO = (60 / batidas.bpm) * 4;
const seg = (c) => Number((batidas.inicio + c * COMPASSO).toFixed(3));
const n3 = (x) => Number(x.toFixed(3));

const duracaoMidia = (arquivo) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arquivo]).toString().trim());

// ---- Fontes ------------------------------------------------------------------
const fontes = join(raiz, "assets", "fontes");
mkdirSync(fontes, { recursive: true });
const pesos = [400, 500, 700, 900];
if (pesos.some((p) => !existsSync(join(fontes, `satoshi-${p}.woff2`)))) {
  const css = await (await fetch("https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900&display=swap")).text();
  for (const bloco of css.split("@font-face").slice(1)) {
    const url = bloco.match(/url\('([^']+\.woff2)'\)/)?.[1];
    const peso = bloco.match(/font-weight:\s*(\d+)/)?.[1];
    if (!url || !peso) continue;
    const resp = await fetch(url.startsWith("//") ? `https:${url}` : url);
    if (!resp.ok) throw new Error(`Falha ao baixar a Satoshi ${peso}: HTTP ${resp.status}`);
    writeFileSync(join(fontes, `satoshi-${peso}.woff2`), Buffer.from(await resp.arrayBuffer()));
  }
}
const faces = pesos
  .map((p) => `@font-face { font-family: "Satoshi"; font-weight: ${p}; src: url("assets/fontes/satoshi-${p}.woff2") format("woff2"); }`)
  .join("\n      ");

// ---- Three.js do próprio projeto (npm), servido como arquivo local ----------
const lib = join(raiz, "assets", "lib");
mkdirSync(lib, { recursive: true });
writeFileSync(join(lib, "three.min.js"), readFileSync(join(raiz, "..", "node_modules", "three", "build", "three.min.js")));

// ---- Trechos e quadros ---------------------------------------------------------
const quadros = join(raiz, "assets", "quadros");
mkdirSync(quadros, { recursive: true });
const telas = anuncio.blocos.filter((b) => b.tipo === "tela");
for (const t of telas) {
  const arquivo = join(raiz, "assets", "telas", `${t.id}.mp4`);
  if (!existsSync(arquivo)) throw new Error(`Falta o trecho ${t.id}. Rode npm run gravar:anuncio.`);
  const marcasArquivo = join(raiz, "assets", "telas", `${t.id}.json`);
  t.marcas = existsSync(marcasArquivo) ? JSON.parse(readFileSync(marcasArquivo, "utf8")).marcas : [];
  t.duracao = n3(seg(t.ate) - seg(t.de));
  const total = duracaoMidia(arquivo);
  const primeira = t.marcas.find((m) => m.tipo !== "rolar");
  const sugerido = t.trecho ?? (primeira ? Math.max(0, primeira.de - 0.3) : total - t.duracao - 0.05);
  t.midia = n3(Math.min(Math.max(0, sugerido), Math.max(0, total - t.duracao - 0.05)));
  // `partes`: trechos do vídeo gravado emendados num corte seco, para pular
  // uma espera (carregamento) sem perder a ação. Padrão: um trecho só.
  t.partes = (t.partes ?? [[t.midia, t.duracao]]).map(([m, dur]) => [n3(m), n3(dur)]);
  const soma = n3(t.partes.reduce((s, [, dur]) => s + dur, 0));
  if (Math.abs(soma - t.duracao) > 0.01) throw new Error(`${t.id}: as partes somam ${soma} s, o bloco tem ${t.duracao} s.`);
  for (const [m, dur] of t.partes) if (m + dur > total) throw new Error(`${t.id}: a parte ${m}+${dur} passa do fim do vídeo (${total} s).`);
  const ultima = t.partes[t.partes.length - 1];
  for (const [nome, instante] of [["ini", t.partes[0][0]], ["fim", ultima[0] + ultima[1] - 0.08]]) {
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-ss", instante.toFixed(3), "-i", arquivo,
      "-frames:v", "1", "-vf", "scale=1440:810", join(quadros, `${t.id}-${nome}.png`),
    ]);
  }
}

// ---- Composições -------------------------------------------------------------
const pasta = join(raiz, "compositions");
rmSync(pasta, { recursive: true, force: true });
mkdirSync(pasta, { recursive: true });

const base = `
    #root { position: absolute; inset: 0; overflow: hidden; background: #13131a; font-family: "Satoshi", sans-serif; color: #fff; }
`;

// Janela das telas: grande, centrada, sobre o fundo desfocado.
const QX = 120, QY = 68, QW = 1680, QH = 945;
const CHEIA = W / QW;
const DESLOC_Y = H / 2 - (QY + QH / 2);
const ZOOM = 1.6;

/**
 * Câmera que segue o mouse: aproxima quando a pessoa clica ou digita, segue
 * o cursor entre as ações e volta a abrir para mostrar o contexto. Tempos em
 * segundos do trecho gravado; `cortes` do anuncio.json entram como cortes secos.
 */
const camera = (t) => {
  const pos = (cx, cy, z) => {
    const x = Math.min(0, Math.max(QW - QW * z, QW / 2 - cx * QW * z));
    const y = Math.min(0, Math.max(QH - QH * z, QH / 2 - cy * QH * z));
    return { x: n3(x), y: n3(y), scale: n3(z) };
  };
  const chaves = [];
  const acoes = t.marcas.filter((m) => m.tipo !== "rolar");
  const grupos = [];
  for (const m of acoes) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && m.de - ultimo[ultimo.length - 1].ate < 1.1) ultimo.push(m);
    else grupos.push([m]);
  }
  for (const g of grupos) {
    const alvo = g.find((m) => m.tipo !== "mover") ?? g[0];
    chaves.push({ t: Math.max(0, g[0].de - 0.35), d: 0.55, ease: "power3.inOut", ...pos(alvo.x, alvo.y, ZOOM) });
    for (const m of g.slice(1)) {
      if (m.tipo === "mover") chaves.push({ t: m.de, d: Math.max(0.3, m.ate - m.de + 0.15), ease: "power2.inOut", ...pos(m.x, m.y, ZOOM) });
    }
    const fim = g[g.length - 1].ate;
    chaves.push({ t: fim + 0.55, d: 0.65, ease: "power3.inOut", ...pos(0.5, 0.5, 1) });
  }
  for (const m of t.marcas.filter((m) => m.tipo === "rolar")) chaves.push({ t: m.de, d: 0.45, ease: "power3.inOut", ...pos(0.5, 0.5, 1) });
  for (const [batida, cx, cy, z] of t.cortes ?? []) chaves.push({ t: t.midia + batida * (60 / batidas.bpm), d: 0, ease: "none", ...pos(cx, cy, z) });
  chaves.sort((a, b) => a.t - b.t);
  return chaves;
};

/**
 * Câmera escrita à mão, cena a cena, em segundos do próprio bloco:
 * `cam: [[t, cx, cy, zoom, duração]]`, com duração 0 para corte seco.
 * cx e cy são a fração da tela que fica no centro.
 */
const cameraEscrita = (t) => {
  const pos = (cx, cy, z) => {
    const x = Math.min(0, Math.max(QW - QW * z, QW / 2 - cx * QW * z));
    const y = Math.min(0, Math.max(QH - QH * z, QH / 2 - cy * QH * z));
    return { x: n3(x), y: n3(y), scale: n3(z) };
  };
  return t.cam.map(([tempo, cx, cy, z, dur, ease]) => ({ t: tempo, d: dur, ease: ease ?? "power3.inOut", ...pos(cx, cy, z) }));
};

const composicaoTela = (t) => {
  const id = t.id;
  const d = t.duracao;
  const escrita = Array.isArray(t.cam);
  const chaves = escrita ? cameraEscrita(t) : camera(t);
  let inicioParte = 0;
  const videos = t.partes
    .map(([m, dur], i) => {
      const v = `        <video id="${id}-video${i ? `-${i}` : ""}" class="clip ${id}-video" src="assets/telas/${id}.mp4" data-start="${n3(inicioParte)}" data-duration="${dur}" data-media-start="${m}" data-track-index="${i}" muted playsinline></video>`;
      inicioParte += dur;
      return v;
    })
    .join("\n");
  const alvoCam = escrita ? "tl" : "cam";
  return `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; }
    #${id}-janela { position: absolute; left: ${QX}px; top: ${QY}px; width: ${QW}px; height: ${QH}px; border-radius: 18px; overflow: hidden; background: #f6f6f9; box-shadow: 0 40px 120px #05050aa6, 0 0 0 1px #ffffff1f; }
    #${id}-camada { position: absolute; left: 0; top: 0; width: ${QW}px; height: ${QH}px; transform-origin: 0 0; }
    .${id}-video { position: absolute; left: 0; top: 0; width: ${QW}px; height: ${QH}px; object-fit: cover; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
    <div id="${id}-janela">
      <div id="${id}-camada">
${videos}
      </div>
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${escrita ? "" : `    // A câmera percorre o tempo do trecho gravado, do instante usado no corte.
    const cam = gsap.timeline({ paused: true });
    cam.set("#${id}-camada", { x: 0, y: 0, scale: 1 }, 0);`}
${escrita && !(chaves[0]?.t === 0 && chaves[0]?.d === 0) ? `    tl.set("#${id}-camada", { x: 0, y: 0, scale: 1 }, 0);` : ""}
${chaves.map((k) => k.d === 0
      ? `    ${alvoCam}.set("#${id}-camada", { x: ${k.x}, y: ${k.y}, scale: ${k.scale} }, ${n3(k.t)});`
      : `    ${alvoCam}.to("#${id}-camada", { x: ${k.x}, y: ${k.y}, scale: ${k.scale}, duration: ${n3(k.d)}, ease: "${k.ease}" }, ${n3(k.t)});`).join("\n")}
${escrita ? "" : `    cam.set({}, {}, ${n3(t.midia + d + 1)});
    tl.add(cam.tweenFromTo(${t.midia}, ${n3(t.midia + d)}, { duration: ${d}, ease: "none" }), 0);`}
    ${t.entrada
      ? `tl.fromTo("#${id}-janela", { scale: ${n3(CHEIA)}, y: ${n3(DESLOC_Y)}, borderRadius: 0 }, { scale: 1, y: 0, borderRadius: 18, duration: 0.7, ease: "expo.out" }, 0);`
      : `tl.fromTo("#${id}-janela", { scale: 1.035 }, { scale: 1, duration: 0.45, ease: "expo.out" }, 0);`}
    ${t.saida ? `tl.to("#${id}-janela", { scale: ${n3(CHEIA)}, y: ${n3(DESLOC_Y)}, borderRadius: 0, duration: 0.5, ease: "power3.in" }, ${n3(d - 0.5)});` : ""}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
};

// Cartela: pouco texto, grande, sozinho na tela, entre os cortes.
const composicaoTexto = (b) => {
  const id = b.id;
  const d = n3(seg(b.ate) - seg(b.de));
  const final = /[.?!]$/.test(b.texto) ? b.texto.slice(-1) : "";
  const linhas = b.texto.slice(0, final ? -1 : undefined).split("<br>").map((l) => l.trim().split(" "));
  // Satoshi 900 com espaçamento -0,05em ocupa cerca de 0,52em por caractere.
  const maior = Math.max(...linhas.map((l) => l.join(" ").length + 1));
  const tamanho = b.tamanho ?? Math.min(190, Math.floor(1560 / (maior * 0.52)));
  const html = linhas
    .map((palavras, li) => `<div>${palavras
      .map((p, i) => `<span class="${id}-m"><span class="${id}-p">${p}${li === linhas.length - 1 && i === palavras.length - 1 && final ? `<em>${final}</em>` : ""}</span></span>`)
      .join(" ")}</div>`)
    .join("");
  return `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; font-family: "Satoshi", sans-serif; color: #fff; }
    #${id}-texto { position: absolute; left: 160px; right: 160px; top: 0; bottom: 0; display: flex; align-items: center; font-size: ${tamanho}px; line-height: 1.02; font-weight: 900; letter-spacing: -0.05em; }
    #${id}-texto em { font-style: normal; color: #ff7057; }
    .${id}-m { display: inline-block; overflow: hidden; padding: 0 0.04em 0.12em; margin: 0 -0.04em -0.12em; vertical-align: bottom; }
    .${id}-p { display: inline-block; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
    <div id="${id}-texto"><div>${html}</div></div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(".${id}-p", { yPercent: 110 }, { yPercent: 0, duration: 0.5, ease: "expo.out", stagger: 0.07 }, 0.02);
    tl.fromTo("#${id}-texto", { scale: 0.97 }, { scale: 1.02, duration: ${d}, ease: "none" }, 0);
    tl.to(".${id}-p", { yPercent: -110, duration: 0.25, ease: "power3.in", stagger: 0.03 }, ${n3(d - 0.3)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
};

// Fundo das telas e cartelas: manchas nas cores das jornadas, desfocadas,
// que deslizam devagar durante o filme inteiro.
const composicaoFundo = (total) => `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; background: #101017; }
    .fundo-mancha { position: absolute; border-radius: 50%; filter: blur(110px); }
    #fundo-a { left: -260px; top: -320px; width: 1100px; height: 900px; background: #ff705766; }
    #fundo-b { right: -300px; top: 120px; width: 1000px; height: 1000px; background: #9843ff4d; }
    #fundo-c { left: 520px; bottom: -520px; width: 1100px; height: 800px; background: #68ee952e; }
    #fundo-grade { position: absolute; inset: 0; background-image: radial-gradient(#ffffff0d 1px, transparent 1px); background-size: 28px 28px; }
  </style>
  <div id="root" data-composition-id="fundo" data-width="${W}" data-height="${H}">
    <div id="fundo-a" class="fundo-mancha"></div>
    <div id="fundo-b" class="fundo-mancha"></div>
    <div id="fundo-c" class="fundo-mancha"></div>
    <div id="fundo-grade"></div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const ciclos = Math.max(0, Math.floor(${total} / 16) - 1);
    tl.fromTo("#fundo-a", { x: 0, y: 0 }, { x: 260, y: 120, duration: 8, ease: "sine.inOut", yoyo: true, repeat: ciclos * 2 + 1 }, 0);
    tl.fromTo("#fundo-b", { x: 0, y: 0 }, { x: -220, y: -160, duration: 8, ease: "sine.inOut", yoyo: true, repeat: ciclos * 2 + 1 }, 0);
    tl.fromTo("#fundo-c", { x: 0, y: 0 }, { x: -260, y: -80, duration: 8, ease: "sine.inOut", yoyo: true, repeat: ciclos * 2 + 1 }, 0);
    window.__timelines["fundo"] = tl;
  </script>
</template>
`;

// Cena 3D: aparelhos sobre o tecido escuro do login, com as três jornadas em fio.
const composicao3d = (b) => {
  const id = b.id;
  const inicio = seg(b.de);
  const d = n3(seg(b.ate) - inicio);
  const frases = (b.frases ?? [])
    .map(([de, ate, texto], i) => ({ i, de: n3(seg(b.de + de) - inicio), ate: n3(seg(b.de + ate) - inicio), texto }));
  const marca = b.marca ? { de: n3(seg(b.de + b.marca[0]) - inicio), ate: n3(seg(b.de + b.marca[1]) - inicio) } : null;
  const trocas = (b.trocas ?? []).map(([c, aparelho, img]) => [n3(seg(b.de + c) - inicio), aparelho, img]);
  const texturas = [...new Set([...Object.values(b.telas), ...trocas.map((t) => t[2])])];
  const config = {
    duracao: d,
    inicio,
    camera: b.camera,
    origem: b.origem ?? null,
    mergulho: b.mergulho ?? null,
    telas: b.telas,
    trocas,
    texturas,
    // Janelas em que um texto cobre a cena: as telas escurecem para dar leitura.
    escurecer: [...frases.map((f) => [f.de, f.ate, 0.5]), ...(marca ? [[marca.de, marca.ate, 0.78]] : [])],
  };
  return `<template>
  <style>${base}
    #${id}-canvas { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
    #${id}-veu { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 55%, #13131a00 40%, #13131acc 100%); }
    .${id}-frase { position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 84px; line-height: 1.05; font-weight: 900; letter-spacing: -0.04em; text-shadow: 0 6px 40px #13131acc; opacity: 0; visibility: hidden; }
    #${id}-marca { position: absolute; left: 0; right: 0; top: 380px; text-align: center; opacity: 0; visibility: hidden; }
    #${id}-nome { font-size: 196px; font-weight: 900; letter-spacing: -0.045em; line-height: 1; }
    #${id}-nome em { font-style: normal; color: #ff7057; }
    #${id}-lema { margin-top: 26px; font-size: 44px; font-weight: 500; color: #d9d9e3; }
    #${id}-pilares { margin-top: 40px; display: flex; justify-content: center; gap: 22px; }
    .${id}-pilar { display: flex; align-items: center; gap: 12px; padding: 14px 26px; border-radius: 100px; background: #ffffff12; font-size: 26px; font-weight: 700; }
    .${id}-pilar span { width: 12px; height: 12px; border-radius: 50%; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
    <canvas id="${id}-canvas" width="${W}" height="${H}"></canvas>
    <div id="${id}-veu"></div>
${frases.map((f) => `    <div id="${id}-f${f.i}" class="${id}-frase">${f.texto}</div>`).join("\n")}
${marca ? `    <div id="${id}-marca">
      <div id="${id}-nome">Trilhas<em>.</em></div>
      <div id="${id}-lema">Aprender, aplicar, refletir.</div>
      <div id="${id}-pilares">
        <div class="${id}-pilar"><span style="background:#ff7057"></span>Flow · Você</div>
        <div class="${id}-pilar"><span style="background:#9843ff"></span>Focus · Trabalho</div>
        <div class="${id}-pilar"><span style="background:#68ee95"></span>Mastery · Time</div>
      </div>
    </div>` : ""}
  </div>
  <script>
    (() => {
      const cfg = ${JSON.stringify(config)};
      const canvas = document.getElementById("${id}-canvas");
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(${W}, ${H}, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const cena = new THREE.Scene();
      cena.background = new THREE.Color("#13131a");
      cena.fog = new THREE.Fog("#13131a", 11, 26);
      const camera = new THREE.PerspectiveCamera(35, ${W / H}, 0.05, 100);

      // Luz: principal quente, contorno frio, preenchimento baixo coral.
      cena.add(new THREE.HemisphereLight("#d9d9ff", "#13131a", 0.55));
      const chave = new THREE.DirectionalLight("#ffe7da", 1.6);
      chave.position.set(-4, 7, 6);
      cena.add(chave);
      const contorno = new THREE.DirectionalLight("#9fa6ff", 1.1);
      contorno.position.set(5, 4, -6);
      cena.add(contorno);
      const coral = new THREE.PointLight("#ff7057", 6, 9, 2);
      coral.position.set(0, 0.6, 1.6);
      cena.add(coral);

      // Aparelhos.
      const grafite = new THREE.MeshStandardMaterial({ color: "#262632", metalness: 0.45, roughness: 0.42 });
      const deque = new THREE.MeshStandardMaterial({ color: "#2c2d3d", metalness: 0.35, roughness: 0.5 });
      const preto = new THREE.MeshStandardMaterial({ color: "#07070b", metalness: 0.2, roughness: 0.3 });
      const telaMat = () => new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
      const aparelhos = {};

      const notebook = new THREE.Group();
      const baseNb = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 2.25), deque);
      baseNb.position.y = 0.05;
      notebook.add(baseNb);
      const teclado = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.01, 1.05), preto);
      teclado.position.set(0, 0.105, -0.25);
      notebook.add(teclado);
      const dobra = new THREE.Group();
      dobra.position.set(0, 0.1, -1.1);
      dobra.rotation.x = -0.24;
      notebook.add(dobra);
      const tampa = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.08, 0.07), grafite);
      tampa.position.set(0, 1.04, -0.02);
      dobra.add(tampa);
      const molduraNb = new THREE.Mesh(new THREE.PlaneGeometry(3.18, 1.96), preto);
      molduraNb.position.set(0, 1.04, 0.016);
      dobra.add(molduraNb);
      const telaNb = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 1.71), telaMat());
      telaNb.position.set(0, 1.07, 0.018);
      dobra.add(telaNb);
      notebook.position.set(0, 0, 0);
      cena.add(notebook);
      aparelhos.notebook = { tela: telaNb, altura: 1.71, largura: 3.04 };

      const tablet = new THREE.Group();
      const corpoTb = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.56, 0.07), grafite);
      tablet.add(corpoTb);
      const telaTb = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 1.33), telaMat());
      telaTb.position.z = 0.037;
      tablet.add(telaTb);
      const apoio = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.05), deque);
      apoio.position.set(0, -0.3, -0.35);
      apoio.rotation.x = 0.55;
      tablet.add(apoio);
      tablet.position.set(-3.35, 0.78, 0.35);
      tablet.rotation.set(-0.16, 0.42, 0);
      cena.add(tablet);
      aparelhos.tablet = { tela: telaTb, altura: 1.33, largura: 2.36 };

      const forma = new THREE.Shape();
      const lw = 0.92, lh = 1.9, r = 0.15;
      forma.moveTo(-lw / 2 + r, -lh / 2);
      forma.lineTo(lw / 2 - r, -lh / 2);
      forma.quadraticCurveTo(lw / 2, -lh / 2, lw / 2, -lh / 2 + r);
      forma.lineTo(lw / 2, lh / 2 - r);
      forma.quadraticCurveTo(lw / 2, lh / 2, lw / 2 - r, lh / 2);
      forma.lineTo(-lw / 2 + r, lh / 2);
      forma.quadraticCurveTo(-lw / 2, lh / 2, -lw / 2, lh / 2 - r);
      forma.lineTo(-lw / 2, -lh / 2 + r);
      forma.quadraticCurveTo(-lw / 2, -lh / 2, -lw / 2 + r, -lh / 2);
      const celular = new THREE.Group();
      const corpoCel = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 10 }), grafite);
      corpoCel.position.z = -0.035;
      celular.add(corpoCel);
      const telaCel = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.82), telaMat());
      telaCel.position.z = 0.054;
      celular.add(telaCel);
      celular.position.set(2.95, 0.98, 0.75);
      celular.rotation.set(-0.12, -0.5, 0.04);
      cena.add(celular);
      aparelhos.celular = { tela: telaCel, altura: 1.82, largura: 0.84 };

      // O tecido: uma malha escura que ondula e afunda sob cada aparelho,
      // como os cartões do login afundam perto do cursor.
      const tecidoGeo = new THREE.PlaneGeometry(40, 30, 150, 110);
      tecidoGeo.rotateX(-Math.PI / 2);
      const tecido = new THREE.Mesh(tecidoGeo, new THREE.MeshStandardMaterial({ color: "#2a2a38", roughness: 0.78, metalness: 0.08 }));
      tecido.position.y = -0.02;
      cena.add(tecido);
      const original = Float32Array.from(tecidoGeo.attributes.position.array);
      const covas = [[0, 0, 1.9, 0.22], [-3.35, 0.35, 1.3, 0.16], [2.95, 0.75, 0.8, 0.12]];
      const altura = (x, z, t) => {
        let y = Math.sin(x * 0.42 + t * 0.55) * 0.09 + Math.cos(z * 0.37 - t * 0.42) * 0.08 + Math.sin((x + z) * 0.9 + t * 0.8) * 0.025;
        for (const [cx, cz, raio, prof] of covas) y -= prof * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (raio * raio));
        return y;
      };
      // Três fios nas cores das jornadas, deitados sobre o tecido.
      const fios = [["#ff7057", -2.6], ["#9843ff", -3.4], ["#68ee95", -4.2]].map(([cor, z]) => {
        const n = 220;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3));
        const idx = [];
        for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        geo.setIndex(idx);
        const malha = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cor, toneMapped: false, side: THREE.DoubleSide }));
        cena.add(malha);
        return { geo, z, n };
      });
      const atualizarTecido = (t) => {
        const pos = tecidoGeo.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) pos[i + 1] = altura(original[i], original[i + 2], t);
        tecidoGeo.attributes.position.needsUpdate = true;
        tecidoGeo.computeVertexNormals();
        for (const fio of fios) {
          const p = fio.geo.attributes.position.array;
          for (let i = 0; i <= fio.n; i++) {
            const x = -16 + (32 * i) / fio.n;
            const z = fio.z + Math.sin(x * 0.3 + fio.z) * 0.35;
            const y = altura(x, z, t) + 0.012;
            p.set([x, y, z - 0.035, x, y, z + 0.035], i * 6);
          }
          fio.geo.attributes.position.needsUpdate = true;
        }
      };

      // Texturas das telas.
      const carregador = new THREE.TextureLoader();
      const tex = {};
      const prontas = Promise.all(cfg.texturas.map((caminho) => new Promise((ok) => {
        carregador.load("assets/" + caminho, (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = renderer.capabilities.getMaxAnisotropy();
          tex[caminho] = t;
          ok();
        }, undefined, () => ok());
      })));
      const telaEm = (aparelho, t) => {
        let img = cfg.telas[aparelho];
        for (const [quando, ap, nova] of cfg.trocas) if (ap === aparelho && t >= quando) img = nova;
        return tex[img];
      };

      // Câmera: posições-chave, e o ponto que enche o quadro com uma tela.
      cena.updateMatrixWorld(true);
      const encher = (nome) => {
        const a = aparelhos[nome];
        const centro = a.tela.localToWorld(new THREE.Vector3(0, 0, 0));
        const frente = a.tela.localToWorld(new THREE.Vector3(0, 0, 1)).sub(centro).normalize();
        const dist = (a.altura / 2) / Math.tan(THREE.MathUtils.degToRad(35 / 2));
        const cima = a.tela.localToWorld(new THREE.Vector3(0, 1, 0)).sub(centro).normalize();
        return { pos: centro.clone().add(frente.multiplyScalar(dist)), alvo: centro, cima };
      };
      const k = (x, y, z, ax, ay, az) => ({ pos: new THREE.Vector3(x, y, z), alvo: new THREE.Vector3(ax, ay, az), cima: new THREE.Vector3(0, 1, 0) });
      const largo = k(0.4, 3.6, 8.6, 0, 0.55, 0);
      const perto = (nome) => {
        const e = encher(nome);
        const recuo = e.pos.clone().sub(e.alvo).multiplyScalar(2.6).add(e.alvo);
        recuo.y += 0.5;
        return { pos: recuo, alvo: e.alvo.clone(), cima: new THREE.Vector3(0, 1, 0) };
      };
      const D = cfg.duracao;
      const suave = (x) => x * x * (3 - 2 * x);
      const entrar = (x) => x * x * x;
      const sair = (x) => 1 - Math.pow(1 - x, 3);
      let chaves;
      if (cfg.camera === "abertura") {
        chaves = [[0, k(7.5, 6.2, 11), suave], [D * 0.62, k(1.2, 2.9, 6.6, 0, 0.8, 0), suave], [D * 0.84, perto(cfg.mergulho), suave], [D, encher(cfg.mergulho), entrar]];
      } else if (cfg.camera === "virada") {
        chaves = [[0, encher(cfg.origem), suave], [D * 0.32, perto(cfg.origem), sair], [D * 0.55, largo, suave], [D * 0.8, perto(cfg.mergulho), suave], [D, encher(cfg.mergulho), entrar]];
      } else {
        chaves = [[0, encher(cfg.origem), suave], [D * 0.25, perto(cfg.origem), sair], [D * 0.5, k(5.2, 3.4, 8.4, 0, 0.7, 0), suave], [D, k(-3.4, 2.7, 8.6, 0, 0.7, 0), suave]];
      }
      const posicionar = (t) => {
        let i = 0;
        while (i < chaves.length - 2 && t > chaves[i + 1][0]) i++;
        const [t0, a] = chaves[i];
        const [t1, b, curva] = chaves[i + 1];
        const x = curva(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
        camera.position.lerpVectors(a.pos, b.pos, x);
        camera.up.lerpVectors(a.cima, b.cima, x).normalize();
        camera.lookAt(new THREE.Vector3().lerpVectors(a.alvo, b.alvo, x));
      };

      // Leve flutuação dos aparelhos, função só do tempo.
      const base = { tablet: tablet.position.y, celular: celular.position.y };
      const brilho = (t) => {
        let k = 0;
        for (const [de, ate, forca] of cfg.escurecer) {
          const e = Math.min(1, Math.max(0, (t - de + 0.15) / 0.35), Math.max(0, (ate - t) / 0.35));
          k = Math.max(k, e * forca);
        }
        return 1 - k;
      };
      const desenhar = (t) => {
        atualizarTecido(cfg.inicio + t);
        tablet.position.y = base.tablet + Math.sin((cfg.inicio + t) * 0.9) * 0.03;
        celular.position.y = base.celular + Math.sin((cfg.inicio + t) * 1.1 + 1) * 0.04;
        for (const nome of ["notebook", "tablet", "celular"]) {
          const m = aparelhos[nome].tela.material;
          const t2 = telaEm(nome, t);
          if (m.map !== t2) { m.map = t2 ?? null; m.needsUpdate = true; }
          m.color.setScalar(brilho(t));
        }
        posicionar(t);
        renderer.render(cena, camera);
      };
      window.__hf = window.__hf || {};
      window.__hf.buildReady = window.__hf.buildReady || {};
      window.__hf.buildReady["${id}"] = prontas;
      window.addEventListener("hf-seek", (e) => {
        const t = e.detail.time - cfg.inicio;
        // A cena vale em [0, D): no instante D ela já saiu de quadro.
        if (t < 0 || t >= D) return;
        e.detail.waitUntil(prontas.then(() => desenhar(t)));
      });
      prontas.then(() => desenhar(0));
    })();

    const tl = gsap.timeline({ paused: true });
${b.origem ? `    tl.fromTo("#${id}-veu", { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "power2.out" }, 0);` : ""}
${b.mergulho ? `    tl.to("#${id}-veu", { opacity: 0, duration: 0.5, ease: "power2.in" }, ${n3(d - 0.5)});` : ""}
${frases
  .map(
    (f) => `    tl.set("#${id}-f${f.i}", { visibility: "visible" }, ${f.de});
    tl.fromTo("#${id}-f${f.i}", { opacity: 0, y: 30, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.42, ease: "expo.out" }, ${f.de});
    tl.to("#${id}-f${f.i}", { opacity: 0, y: -16, duration: 0.25, ease: "power2.in" }, ${n3(f.ate - 0.27)});
    tl.set("#${id}-f${f.i}", { visibility: "hidden" }, ${f.ate});`,
  )
  .join("\n")}
${marca ? `    tl.set("#${id}-marca", { visibility: "visible" }, ${marca.de});
    tl.fromTo("#${id}-nome", { opacity: 0, scale: 0.92, filter: "blur(10px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.5, ease: "expo.out", immediateRender: false }, ${marca.de});
    tl.fromTo("#${id}-marca", { opacity: 0 }, { opacity: 1, duration: 0.2 }, ${marca.de});
    tl.fromTo("#${id}-lema", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.42, ease: "expo.out" }, ${n3(marca.de + 0.5)});
    tl.fromTo(".${id}-pilar", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.42, ease: "expo.out", stagger: 0.5 }, ${n3(marca.de + 1)});
    ${marca.ate < d - 0.05 ? `tl.to("#${id}-marca", { opacity: 0, duration: 0.3 }, ${n3(marca.ate - 0.3)});
    tl.set("#${id}-marca", { visibility: "hidden" }, ${marca.ate});` : ""}` : ""}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
};

const gerar = { tela: composicaoTela, texto: composicaoTexto, "3d": composicao3d };
for (const b of anuncio.blocos) writeFileSync(join(pasta, `${b.id}.html`), gerar[b.tipo](b));

const total = n3(Math.min(batidas.duracao, seg(Math.max(...anuncio.blocos.map((b) => b.ate)))));
writeFileSync(join(pasta, "fundo.html"), composicaoFundo(total));
// Sons nas ações: clique onde o mouse clica, passagem nas viradas, toque nas cartelas.
let nEfeito = 0;
const efeito = (nome, inicio, dur, volume) =>
  `      <audio id="efeito-${++nEfeito}" class="clip" src="assets/efeitos/${nome}.wav" data-start="${n3(inicio)}" data-duration="${dur}" data-track-index="3" data-volume="${volume}"></audio>`;
const efeitos = anuncio.blocos.flatMap((b) => {
  const inicio = seg(b.de);
  if (b.tipo === "tela") {
    let antes = 0;
    return b.partes.flatMap(([m0, dur]) => {
      const desloc = antes;
      antes += dur;
      return b.marcas
        .filter((m) => m.tipo === "clique" && m.de >= m0 && m.de < m0 + dur - 0.05)
        .map((m) => efeito("clique", inicio + desloc + m.de - m0, 0.08, 0.7));
    });
  }
  if (b.tipo === "texto") return [efeito("toque", inicio, 0.25, 0.35)];
  if (b.camera === "virada") return [efeito("passagem", inicio - 0.3, 0.9, 0.6)];
  return [];
});
const hosts = anuncio.blocos
  .map((b) => {
    const de = seg(b.de);
    return `      <div id="${b.id}" data-composition-id="${b.id}" data-composition-src="compositions/${b.id}.html" data-start="${de}" data-duration="${n3(seg(b.ate) - de)}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}"></div>`;
  })
  .join("\n");

writeFileSync(
  join(raiz, "index.html"),
  `<!doctype html>
<!-- Gerado por scripts/montar-anuncio.mjs a partir de anuncio.json. Edite o JSON e rode npm run montar:anuncio. -->
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <script src="assets/lib/three.min.js"></script>
    <style>
      ${faces}
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #13131a; }
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${W}" data-height="${H}">
      <div id="fundo" data-composition-id="fundo" data-composition-src="compositions/fundo.html" data-start="0" data-duration="${total}" data-track-index="0" data-track-kind="graphics" data-width="${W}" data-height="${H}"></div>
${hosts}
${efeitos.join("\n")}
      <audio id="musica" class="clip" src="assets/${batidas.arquivo ?? "musica.wav"}" data-start="0" data-duration="${total}" data-track-index="2" data-volume="1.25"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`,
);
console.log(`Anúncio montado: ${anuncio.blocos.length} blocos, ${total} s, ${batidas.bpm} bpm.`);
