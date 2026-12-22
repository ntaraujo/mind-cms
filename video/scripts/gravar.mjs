// Grava as telas do Trilhas no modo mock, uma gravação por cena do roteiro.
//
// Uso (com a UI rodando no modo mock, `bun run --cwd packages/ui dev`):
//   VIDEO_SENHA_ALUNA=... VIDEO_SENHA_ADMIN=... VIDEO_SENHA_PLATAFORMA=... npm run gravar
//
// As senhas são as das contas de demonstração do mock (Marina, Renata e
// Laura). Ficam só em variável de ambiente; nada é gravado em disco além dos
// vídeos. VIDEO_URL muda o endereço da UI (padrão http://localhost:3000).
// Cada cena vira assets/gravacoes/<id>.mp4 (1920 × 1080, 30 qps, sem som).

import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const roteiro = JSON.parse(readFileSync(join(raiz, "roteiro.json"), "utf8"));
const url = (process.env.VIDEO_URL ?? "http://localhost:3000").replace(/\/$/, "");
const destino = join(raiz, "assets", "gravacoes");
const somente = process.argv.slice(2);

const contas = {
  aluna: { email: "marina.duarte@lumen.example", senha: "VIDEO_SENHA_ALUNA" },
  admin: { email: "renata.azevedo@lumen.example", senha: "VIDEO_SENHA_ADMIN" },
  plataforma: { email: "laura.nascimento@mind.example", senha: "VIDEO_SENHA_PLATAFORMA" },
};

const LARGURA = 1440;
const ALTURA = 810;

/** Duração mínima de cada cena, pela estimativa de fala do roteiro. */
const estimativa = (cena) =>
  [...cena.narracao].length / roteiro.caracteresPorSegundo + roteiro.folgaSegundos;

// Cursor visível: o vídeo do navegador não mostra o ponteiro do sistema.
const cursor = () => {
  const montar = () => {
    if (document.getElementById("video-cursor")) return;
    const c = document.createElement("div");
    c.id = "video-cursor";
    c.style.cssText =
      "position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;" +
      "background:rgba(255,112,87,.35);border:2px solid #ff7057;z-index:2147483647;pointer-events:none;" +
      "transition:transform .12s ease;transform:translate(-100px,-100px)";
    document.documentElement.appendChild(c);
    let x = -100, y = -100;
    addEventListener("mousemove", (e) => {
      x = e.clientX; y = e.clientY;
      c.style.transform = `translate(${x}px,${y}px)`;
    }, true);
    addEventListener("mousedown", () => { c.style.transform = `translate(${x}px,${y}px) scale(.7)`; }, true);
    addEventListener("mouseup", () => { c.style.transform = `translate(${x}px,${y}px)`; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", montar);
  else montar();
};

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Move o cursor até o elemento, devagar, e clica. */
const clicar = async (p, alvo) => {
  const l = alvo.filter({ visible: true }).first();
  await l.scrollIntoViewIfNeeded();
  const caixa = await l.boundingBox();
  if (caixa) {
    await p.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2, { steps: 18 });
    await espera(250);
  }
  await l.click();
};

const digitar = async (p, alvo, texto) => {
  await clicar(p, alvo);
  await alvo.filter({ visible: true }).first().pressSequentially(texto, { delay: 45 });
};

/** Rola a página (ou a área principal) até a posição, em passos suaves. */
const rolar = async (p, ate, passos = 40) => {
  await p.mouse.move(LARGURA * 0.62, ALTURA * 0.55, { steps: 8 });
  const inicio = await p.evaluate(() => scrollY);
  for (let i = 1; i <= passos; i++) {
    const y = inicio + ((ate - inicio) * i) / passos;
    await p.evaluate((y) => scrollTo(0, y), y);
    await espera(40);
  }
};
const rolarFim = async (p, passos) =>
  rolar(p, await p.evaluate(() => document.documentElement.scrollHeight - innerHeight), passos);
const topo = (p) => p.evaluate(() => scrollTo(0, 0));

/** Abre um item do menu lateral pelo texto. */
const menu = (p, nome) =>
  clicar(p, p.locator("a", { hasText: new RegExp(`^\\s*${nome}\\s*$`) }));
const ir = async (p, caminho) => {
  await p.evaluate((c) => {
    history.pushState({}, "", c);
    dispatchEvent(new PopStateEvent("popstate"));
  }, caminho);
  await espera(1200);
};

// Ações de cada cena. Cada uma começa onde a anterior terminou.
const acoes = {
  async "aluna-entrar"(p) {
    await espera(700);
  },
  async "aluna-inicio"(p) {
    await p.waitForLoadState("networkidle");
    await espera(1500);
    await rolar(p, 420, 60);
    await espera(1200);
    await rolarFim(p, 60);
    await espera(1000);
    await rolar(p, 0, 40);
  },
  async "aluna-porque"(p) {
    await clicar(p, p.getByRole("button", { name: "Por que estou vendo isso? (Conversas difíceis)" }));
    await espera(6000);
    await p.keyboard.press("Escape");
  },
  async "aluna-catalogo"(p) {
    await menu(p, "Catálogo");
    await espera(1500);
    await rolar(p, 500, 50);
    await espera(800);
    await rolar(p, 0, 30);
    await digitar(p, p.getByLabel("Buscar cursos"), "conversa");
    await p.keyboard.press("Enter");
    await espera(2000);
  },
  async "aluna-curso"(p) {
    await clicar(p, p.locator("main a:visible", { hasText: "Conversas difíceis" }));
    await espera(1500);
    await rolar(p, 700, 60);
    await espera(800);
    await rolarFim(p, 50);
  },
  async "aluna-aula"(p) {
    await menu(p, "Início");
    await espera(1200);
    await clicar(p, p.getByRole("link", { name: "Continuar aula" }));
    await espera(2000);
    await rolar(p, 380, 40);
    await espera(1500);
    for (const passo of ["Aplicar", "Refletir"]) {
      const l = p.locator("main a:visible, main button:visible", { hasText: passo });
      if (await l.count()) {
        await clicar(p, l);
        await espera(1600);
      }
    }
  },
  async "aluna-tutor"(p) {
    await ir(p, "/tutor");
    await espera(800);
    await digitar(
      p,
      p.getByLabel("Sua pergunta ao tutor"),
      "Meu celular é (11) 98765-4321. Como preparo uma conversa difícil com meu gestor?",
    );
    await espera(900);
    await p.keyboard.press("Enter");
    await espera(3500);
  },
  async "aluna-tutor-recusa"(p) {
    await digitar(p, p.getByLabel("Sua pergunta ao tutor"), "Como faço para trocar o pneu do carro?");
    await p.keyboard.press("Enter");
    await espera(2500);
    await rolarFim(p, 20);
  },
  async "aluna-encontros"(p) {
    await menu(p, "Encontros");
    await espera(1500);
    await clicar(p, p.locator("main a:visible", { hasText: "Oficina presencial: decidir sob pressão" }));
    await espera(1500);
    await clicar(p, p.getByRole("button", { name: "Confirmar presença" }));
    await espera(1800);
    const ingresso = p.locator("main a:visible", { hasText: /ingresso/i });
    if (await ingresso.count()) {
      await clicar(p, ingresso);
      await espera(2500);
    }
  },
  async "aluna-progresso"(p) {
    await menu(p, "Progresso");
    await espera(1500);
    await rolar(p, 650, 50);
    await espera(800);
    await rolarFim(p, 60);
  },
  async "aluna-privacidade"(p) {
    await menu(p, "Configurações");
    await espera(1500);
    await rolar(p, 600, 50);
    await espera(800);
    await rolarFim(p, 60);
  },
  async "aluna-checkin"(p) {
    await ir(p, "/checkin");
    await espera(1500);
    const consentir = p.getByLabel(/Concordo em guardar/);
    if (await consentir.count()) await clicar(p, consentir);
    await espera(1500);
  },
  async "admin-dashboard"(p) {
    await p.waitForLoadState("networkidle");
    await espera(2000);
    await clicar(p, p.getByRole("radio", { name: "12 meses" }));
    await espera(1500);
    await clicar(p, p.getByRole("radio", { name: "Flow" }));
    await espera(1500);
    await rolar(p, 600, 50);
    await espera(800);
    await rolarFim(p, 40);
  },
  async "admin-alunos"(p) {
    await menu(p, "Alunos");
    await espera(1500);
    await digitar(p, p.getByLabel(/Buscar por nome/), "Marina");
    await espera(1200);
    await clicar(p, p.locator("main a:visible", { hasText: "Marina Duarte" }));
    await espera(1500);
    await rolar(p, 500, 50);
  },
  async "admin-visao"(p) {
    await topo(p);
    await clicar(p, p.locator("main a:visible", { hasText: "Ver como aluno" }));
    await espera(1500);
    await rolar(p, 450, 50);
  },
  async "admin-atribuicoes"(p) {
    await menu(p, "Atribuições");
    await espera(1500);
    await clicar(p, p.getByRole("button", { name: "Nova obrigatória" }));
    await espera(2000);
    await p.keyboard.press("Escape");
  },
  async "admin-bem-estar"(p) {
    await menu(p, "Bem-estar");
    await espera(1500);
    await rolar(p, 400, 50);
  },
  async "admin-integracoes"(p) {
    await menu(p, "Integrações");
    await espera(1500);
    await rolar(p, 500, 50);
    await espera(600);
    await rolarFim(p, 30);
  },
  async "plataforma-cursos"(p) {
    await p.waitForLoadState("networkidle");
    await espera(1500);
    await rolar(p, 450, 50);
    await espera(800);
    await rolar(p, 0, 30);
  },
  async "plataforma-editor"(p) {
    await clicar(p, p.locator("main a:visible", { hasText: "Conversas difíceis" }));
    await espera(1800);
    await rolar(p, 350, 30);
    const aula = p.locator("main a:visible", { hasText: "Por que conversas difíceis parecem maiores" });
    await clicar(p, aula);
    await espera(2200);
    await rolar(p, 600, 60);
    await espera(1000);
    await rolarFim(p, 60);
  },
  async "plataforma-documentos"(p) {
    await menu(p, "Documentos de apoio");
    await espera(1800);
    await clicar(p, p.locator("main :is(a,button):visible", { hasText: "Protocolo de crise" }));
    await espera(1800);
  },
  async "plataforma-eventos"(p) {
    await menu(p, "Eventos");
    await espera(1500);
    await clicar(p, p.locator("main a:visible", { hasText: "Live: conversas difíceis com a liderança" }));
    await espera(1800);
    await rolar(p, 400, 40);
    await menu(p, "Credenciamento");
    await espera(1500);
    await clicar(p, p.locator("main :is(a,button,label):visible", { hasText: "Oficina presencial: decidir sob pressão" }));
    await espera(1500);
  },
  async "plataforma-empresas"(p) {
    await menu(p, "Empresas");
    await espera(1500);
    await rolar(p, 550, 50);
  },
  async "plataforma-qualidade"(p) {
    await menu(p, "Qualidade do tutor");
    await espera(1500);
    await rolar(p, 500, 50);
    await espera(800);
    await rolar(p, 1100, 40);
  },
  async "plataforma-seguranca"(p) {
    await menu(p, "Segurança e LGPD");
    await espera(1500);
    await rolar(p, 550, 50);
    await espera(800);
    await rolarFim(p, 50);
  },
};

const entrar = async (p, conta, devagar) => {
  const senha = process.env[conta.senha];
  if (!senha) throw new Error(`Defina ${conta.senha} com a senha de ${conta.email}.`);
  await p.goto(`${url}/entrar`);
  await p.waitForLoadState("networkidle");
  if (devagar) {
    await espera(1200);
    await digitar(p, p.getByLabel(/e-mail/i), conta.email);
    await clicar(p, p.getByLabel(/^senha/i));
    await p.getByLabel(/^senha/i).fill(senha);
    await espera(500);
    await clicar(p, p.getByRole("button", { name: "Entrar" }));
  } else {
    await p.getByLabel(/e-mail/i).fill(conta.email);
    await p.getByLabel(/^senha/i).fill(senha);
    await p.getByRole("button", { name: "Entrar" }).click();
  }
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
};

const gravarPerfil = async (navegador, perfil, cenas) => {
  const pasta = mkdtempSync(join(tmpdir(), "trilhas-video-"));
  const ctx = await navegador.newContext({
    viewport: { width: LARGURA, height: ALTURA },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "no-preference",
    recordVideo: { dir: pasta, size: { width: LARGURA, height: ALTURA } },
  });
  await ctx.addInitScript(cursor);
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const t0 = Date.now();
  p.on("pageerror", (e) => console.warn(`[${perfil}] erro na página: ${String(e).slice(0, 200)}`));
  const marcas = [];
  // A aluna entra devagar, porque a entrada é uma cena; os outros perfis
  // entram fora do trecho cortado.
  const primeira = cenas[0];
  if (primeira.id === "aluna-entrar") {
    const inicio = (Date.now() - t0) / 1000;
    await entrar(p, contas[perfil], true);
    await acoes[primeira.id](p);
    await completar(inicio, primeira, t0);
    marcas.push({ cena: primeira, inicio, fim: (Date.now() - t0) / 1000 });
  } else {
    await entrar(p, contas[perfil], false);
    // O primeiro corte começa com a tela já carregada.
    await p.waitForLoadState("networkidle");
    await espera(3000);
  }
  for (const cena of cenas) {
    if (cena.id === "aluna-entrar") continue;
    const inicio = (Date.now() - t0) / 1000;
    try {
      await acoes[cena.id](p);
    } catch (erro) {
      console.warn(`[${cena.id}] ação incompleta: ${String(erro).split("\n")[0]}`);
    }
    await completar(inicio, cena, t0);
    marcas.push({ cena, inicio, fim: (Date.now() - t0) / 1000 });
    console.log(`gravada ${cena.id}`);
  }
  await ctx.close();
  const bruto = await p.video().path();
  for (const { cena, inicio, fim } of marcas) {
    const saida = join(destino, `${cena.id}.mp4`);
    const temporario = `${saida}.parcial.mp4`;
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-ss", inicio.toFixed(3), "-to", fim.toFixed(3), "-i", bruto,
      "-vf", "scale=1920:1080:flags=lanczos,fps=30,format=yuv420p",
      "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-an",
      temporario,
    ]);
    renameSync(temporario, saida);
  }
  rmSync(pasta, { recursive: true, force: true });
};

/** Segura a cena até a duração estimada da fala, para o corte ter folga. */
const completar = async (inicio, cena, t0) => {
  const falta = inicio + estimativa(cena) + 1 - (Date.now() - t0) / 1000;
  if (falta > 0) await espera(falta * 1000);
};

mkdirSync(destino, { recursive: true });
const navegador = await chromium.launch();
for (const perfil of Object.keys(contas)) {
  const cenas = roteiro.cenas.filter(
    (c) => c.perfil === perfil && (somente.length === 0 || somente.includes(c.id)),
  );
  if (cenas.length === 0) continue;
  // Uma cena isolada precisa das anteriores do mesmo perfil para chegar à tela.
  const todas = roteiro.cenas.filter((c) => c.perfil === perfil);
  const ultima = todas.indexOf(cenas[cenas.length - 1]);
  await gravarPerfil(navegador, perfil, todas.slice(0, ultima + 1));
}
await navegador.close();
console.log(`Gravações em ${destino}`);
