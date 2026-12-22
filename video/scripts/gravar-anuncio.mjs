// Grava os trechos curtos do anúncio no modo mock (ou no site, com VIDEO_URL).
//
// Uso, com a UI no ar:
//   VIDEO_SENHA_ALUNA=... VIDEO_SENHA_ALUNO_PONTE=... VIDEO_SENHA_ADMIN=... \
//   VIDEO_SENHA_PLATAFORMA=... npm run gravar:anuncio
//
// Contas de demonstração: Marina (aluna da Lumen), Rafael (aluno da Ponte,
// cujo pacote tem a jornada Mastery), Renata (admin da Lumen) e Laura (equipe
// da plataforma). Cada trecho vira anuncio/assets/telas/<id>.mp4 e as fotos
// para os aparelhos em 3D vão para anuncio/assets/fotos/.
//
// A captura usa o screencast do Chrome com densidade 2 (2880 × 1620), para
// a câmera do anúncio poder aproximar sem perder nitidez. Cada trecho grava
// também <id>.json com os cliques, a digitação e a rolagem, em segundos do
// trecho e em frações da tela, que a câmera segue.

import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clicar, cursor, digitar, entrar, espera, ir, menu, registro, rolar, rolarAte } from "./navegador.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "anuncio");
const url = (process.env.VIDEO_URL ?? "http://localhost:3000").replace(/\/$/, "");
const telas = join(raiz, "assets", "telas");
const fotos = join(raiz, "assets", "fotos");
const LARGURA = 1440;
const ALTURA = 810;
const TRECHO = 5.2; // segundos gravados por trecho; o anúncio usa os últimos 4

const contas = {
  aluna: ["marina.duarte@lumen.example", "VIDEO_SENHA_ALUNA"],
  ponte: ["rafael.lima@ponteseguros.com.br", "VIDEO_SENHA_ALUNO_PONTE"],
  admin: ["renata.azevedo@lumen.example", "VIDEO_SENHA_ADMIN"],
  plataforma: ["laura.nascimento@mind.example", "VIDEO_SENHA_PLATAFORMA"],
};

// Cada trecho: preparar (fora do corte) e mostrar (dentro do corte).
const roteiro = {
  ponte: [
    {
      id: "a-perfil",
      async mostrar(p) {
        await digitar(p, p.getByLabel("Seu cargo"), "Coordenador de projetos", 45);
        await clicar(p, p.locator("label", { hasText: /^\s*Sim\s*$/ }));
        await clicar(p, p.locator("label", { hasText: "Fortalecer o meu time" }));
        await clicar(p, p.locator("label", { hasText: "Dar e receber feedback" }));
      },
    },
    {
      id: "a-catalogo",
      async preparar(p) {
        await clicar(p, p.getByRole("link", { name: "Pular" }).or(p.getByRole("button", { name: "Pular" })));
        await espera(1500);
        await ir(p, "/catalogo");
        await espera(1500);
      },
      async mostrar(p) {
        await clicar(p, p.getByRole("button", { name: "Mastery", exact: true }).or(p.getByRole("radio", { name: "Mastery" })));
        await espera(900);
        await clicar(p, p.locator("main a", { hasText: "Segurança psicológica na prática" }));
        await espera(1200);
        await rolar(p, 520, 40);
      },
    },
    {
      id: "a-aprender",
      async preparar(p) {
        await rolarAte(p, p.locator("main a", { hasText: "Perguntar, admitir e incluir" }), 300, 10);
      },
      async mostrar(p) {
        await clicar(p, p.locator("main a", { hasText: "Perguntar, admitir e incluir" }));
        await espera(1300);
        await rolarAte(p, p.getByText("quais são os riscos desse plano?", { exact: false }), 260, 45);
      },
    },
    {
      id: "a-aplicar",
      async mostrar(p) {
        await clicar(p, p.locator("main :is(a,button)", { hasText: /Aplicar/ }));
        await espera(1500);
      },
    },
    {
      id: "a-refletir",
      async mostrar(p) {
        await clicar(p, p.locator("main :is(a,button)", { hasText: /Refletir/ }));
        await espera(700);
        const campo = p.locator("main textarea");
        await digitar(p, campo, "Na próxima conversa, quero esperar mais antes de falar.", 32);
      },
    },
    {
      id: "a-tutor",
      duracao: 7.5,
      async preparar(p) {
        await ir(p, "/tutor");
        await espera(800);
      },
      async mostrar(p) {
        await digitar(
          p,
          p.getByLabel("Sua pergunta ao tutor"),
          "Meu celular é (11) 98765-4321. Como incluir quem fala pouco na reunião?",
          26,
        );
        await p.keyboard.press("Enter");
        await espera(1200);
      },
    },
  ],
  aluna: [
    {
      id: "a-inicio",
      async mostrar(p) {
        await espera(600);
        await rolar(p, 300, 60);
      },
    },
    {
      id: "a-encontro",
      duracao: 6.5,
      async preparar(p) {
        await menu(p, "Encontros");
        await espera(1200);
      },
      async mostrar(p) {
        await clicar(p, p.locator("main a", { hasText: "Oficina presencial: decidir sob pressão" }));
        await espera(900);
        await clicar(p, p.getByRole("button", { name: "Confirmar presença" }));
        await espera(900);
        const ingresso = p.locator("main a", { hasText: /ingresso/i });
        if (await ingresso.count()) await clicar(p, ingresso);
      },
    },
  ],
  admin: [
    {
      id: "e-dashboard",
      async mostrar(p) {
        await clicar(p, p.getByRole("radio", { name: "12 meses" }));
        await espera(700);
        await rolar(p, 420, 50);
      },
    },
    {
      id: "e-atribuicoes",
      async preparar(p) {
        await menu(p, "Atribuições");
        await espera(1200);
      },
      async mostrar(p) {
        await espera(500);
        await clicar(p, p.getByRole("button", { name: "Nova obrigatória" }));
      },
    },
    {
      id: "e-visao",
      async preparar(p) {
        await p.keyboard.press("Escape");
        await ir(p, "/admin/alunos/usuario-marina");
      },
      async mostrar(p) {
        await clicar(p, p.locator("main a", { hasText: "Ver como aluno" }));
        await espera(1000);
        await rolar(p, 160, 30);
      },
    },
    {
      id: "e-bemestar",
      async preparar(p) {
        await menu(p, "Bem-estar");
        await espera(1200);
      },
      async mostrar(p) {
        await espera(400);
        await rolar(p, 380, 60);
      },
    },
  ],
  plataforma: [
    {
      id: "p-editor",
      async preparar(p) {
        await clicar(p, p.locator("main a", { hasText: "Segurança psicológica na prática" }));
        await espera(1500);
        await rolarAte(p, p.locator("main a", { hasText: "Perguntar, admitir e incluir" }), 300, 10);
      },
      async mostrar(p) {
        await clicar(p, p.locator("main a", { hasText: "Perguntar, admitir e incluir" }));
        await espera(1400);
        await rolar(p, 380, 50);
      },
    },
    {
      id: "p-credenciamento",
      async preparar(p) {
        await menu(p, "Credenciamento");
        await espera(1200);
      },
      async mostrar(p) {
        await espera(400);
        await clicar(p, p.locator("main :is(a,button,label)", { hasText: "Oficina presencial: decidir sob pressão" }));
        await espera(800);
      },
    },
    {
      id: "p-qualidade",
      async preparar(p) {
        await menu(p, "Qualidade do tutor");
        await espera(1200);
      },
      async mostrar(p) {
        await espera(400);
        await rolar(p, 520, 60);
      },
    },
    {
      id: "p-seguranca",
      async preparar(p) {
        await menu(p, "Segurança e LGPD");
        await espera(1200);
      },
      async mostrar(p) {
        await espera(400);
        await rolar(p, 480, 60);
      },
    },
  ],
};

// Fotos no tamanho de celular para a tela do aparelho em 3D.
const fotosCelular = {
  aluna: [["/inicio", "celular-inicio"], ["/tutor", "celular-tutor"], ["/progresso", "celular-progresso"]],
  admin: [["/admin/bem-estar?periodo=12m&jornada=todas", "celular-bemestar"]],
};

const novoContexto = (navegador) =>
  navegador.newContext({
    viewport: { width: LARGURA, height: ALTURA },
    deviceScaleFactor: 2,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  });
const somente = process.argv.slice(2);

const senhaDe = (perfil) => {
  const [email, variavel] = contas[perfil];
  const senha = process.env[variavel];
  if (!senha) throw new Error(`Defina ${variavel} com a senha de ${email}.`);
  return [email, senha];
};

mkdirSync(telas, { recursive: true });
mkdirSync(fotos, { recursive: true });
const navegador = await chromium.launch();

/** Grava um trecho com o screencast do Chrome e monta o MP4 a 30 qps. */
const gravarTrecho = async (p, sessao, trecho) => {
  const pasta = mkdtempSync(join(tmpdir(), "trilhas-trecho-"));
  const quadros = [];
  const aoQuadro = async ({ data, metadata, sessionId }) => {
    const arquivo = join(pasta, `${String(quadros.length).padStart(5, "0")}.jpg`);
    writeFileSync(arquivo, Buffer.from(data, "base64"));
    quadros.push({ arquivo, t: metadata.timestamp });
    await sessao.send("Page.screencastFrameAck", { sessionId });
  };
  sessao.on("Page.screencastFrame", aoQuadro);
  await sessao.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: LARGURA * 2, maxHeight: ALTURA * 2 });
  // Um movimento mínimo garante o primeiro quadro logo no início.
  await p.mouse.move(LARGURA * 0.6, ALTURA * 0.6);
  await espera(250);
  const inicio = Date.now() / 1000;
  registro.lista = [];
  try {
    await trecho.mostrar(p);
  } catch (erro) {
    console.warn(`[${trecho.id}] ação incompleta: ${String(erro).split("\n")[0]}`);
  }
  const duracao = trecho.duracao ?? TRECHO;
  const falta = inicio + duracao - Date.now() / 1000;
  if (falta > 0) await espera(falta * 1000);
  await sessao.send("Page.stopScreencast");
  sessao.off("Page.screencastFrame", aoQuadro);
  const marcas = registro.lista;
  registro.lista = null;

  // Lista de quadros com a duração de cada um, a partir do início do trecho.
  const linhas = [];
  const validos = quadros.filter((q, i) => i === quadros.length - 1 || quadros[i + 1].t > inicio);
  for (const [i, q] of validos.entries()) {
    const de = Math.max(q.t, inicio);
    const ate = i + 1 < validos.length ? validos[i + 1].t : inicio + duracao;
    linhas.push(`file '${q.arquivo}'`, `duration ${Math.max(0.001, ate - de).toFixed(4)}`);
  }
  linhas.push(`file '${validos[validos.length - 1].arquivo}'`);
  writeFileSync(join(pasta, "lista.txt"), linhas.join("\n"));
  const saida = join(telas, `${trecho.id}.mp4`);
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(pasta, "lista.txt"),
    "-vf", `fps=30,scale=${LARGURA * 2}:${ALTURA * 2}:flags=lanczos,format=yuv420p`, "-t", String(duracao),
    "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-an", `${saida}.parcial.mp4`,
  ]);
  renameSync(`${saida}.parcial.mp4`, saida);
  writeFileSync(
    join(telas, `${trecho.id}.json`),
    JSON.stringify({
      duracao,
      marcas: marcas.map((m) => ({
        tipo: m.tipo,
        de: Number((m.de - inicio).toFixed(3)),
        ate: Number((m.ate - inicio).toFixed(3)),
        ...(m.x === undefined ? {} : { x: Number((m.x / LARGURA).toFixed(4)), y: Number((m.y / ALTURA).toFixed(4)) }),
      })),
    }, null, 1),
  );
  await p.screenshot({ path: join(fotos, `${trecho.id}.png`) });
  rmSync(pasta, { recursive: true, force: true });
};

// Foto da tela de entrada, para o notebook da abertura.
{
  const ctx = await novoContexto(navegador);
  const p = await ctx.newPage();
  await p.goto(`${url}/entrar`);
  await p.getByLabel(/e-mail/i).waitFor();
  await espera(2500);
  await p.screenshot({ path: join(fotos, "entrar.png") });
  await ctx.close();
}

for (const [perfil, trechos] of Object.entries(roteiro)) {
  if (somente.length && !trechos.some((t) => somente.includes(t.id))) continue;
  const [email, senha] = senhaDe(perfil);
  const ctx = await novoContexto(navegador);
  await ctx.addInitScript(cursor);
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  const sessao = await ctx.newCDPSession(p);
  await entrar(p, url, email, senha);
  for (const trecho of trechos) {
    try {
      if (trecho.preparar) await trecho.preparar(p);
    } catch (erro) {
      console.warn(`[${trecho.id}] preparo incompleto: ${String(erro).split("\n")[0]}`);
    }
    await espera(300);
    await gravarTrecho(p, sessao, trecho);
    console.log(`gravado ${trecho.id}`);
  }
  await ctx.close();

  if (fotosCelular[perfil]) {
    const cel = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
    });
    const pc = await cel.newPage();
    await entrar(pc, url, email, senha);
    for (const [caminho, nome] of fotosCelular[perfil]) {
      await ir(pc, caminho);
      await espera(1800);
      await pc.screenshot({ path: join(fotos, `${nome}.png`) });
      console.log(`foto ${nome}`);
    }
    await cel.close();
  }
}
await navegador.close();
console.log(`Trechos em ${telas}`);
