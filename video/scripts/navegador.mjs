// Ajudantes de gravação de tela com Playwright, usados pelo anúncio.

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Registro das ações de cada trecho, para a câmera do anúncio seguir o mouse. */
export const registro = { lista: null };
const agora = () => Date.now() / 1000;
const anotar = (marca) => registro.lista?.push(marca);

/**
 * Ponteiro visível (o vídeo do navegador não mostra o do sistema): uma seta
 * escura de borda branca, e um anel coral que se abre a cada clique.
 */
export const cursor = () => {
  const montar = () => {
    if (document.getElementById("video-cursor")) return;
    const estilo = document.createElement("style");
    estilo.textContent =
      "#video-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;" +
      "transform:translate(-100px,-100px);filter:drop-shadow(0 2px 4px rgba(19,19,26,.35))}" +
      ".video-anel{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #ff7057;" +
      "z-index:2147483646;pointer-events:none;animation:video-anel .55s cubic-bezier(.22,1,.36,1) forwards}" +
      "@keyframes video-anel{from{transform:scale(.3);opacity:1}to{transform:scale(1.25);opacity:0}}";
    document.documentElement.appendChild(estilo);
    const c = document.createElement("div");
    c.id = "video-cursor";
    c.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 21 L8.2 16.4 L11.6 24 L15 22.5 L11.7 15 L19 15 Z" fill="#13131a" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => {
      c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`;
    }, true);
    addEventListener("mousedown", (e) => {
      const a = document.createElement("div");
      a.className = "video-anel";
      a.style.left = `${e.clientX}px`;
      a.style.top = `${e.clientY}px`;
      document.documentElement.appendChild(a);
      setTimeout(() => a.remove(), 700);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", montar);
  else montar();
};

/** Move o cursor até o elemento, devagar, e clica. */
export const clicar = async (p, alvo, passos = 16) => {
  const l = alvo.filter({ visible: true }).first();
  await l.scrollIntoViewIfNeeded();
  const caixa = await l.boundingBox();
  if (caixa) {
    const x = caixa.x + caixa.width / 2;
    const y = caixa.y + caixa.height / 2;
    const de = agora();
    await p.mouse.move(x, y, { steps: passos });
    anotar({ tipo: "mover", de, ate: agora(), x, y });
    await espera(180);
    anotar({ tipo: "clique", de: agora(), ate: agora(), x, y });
  }
  await l.click();
};

export const digitar = async (p, alvo, texto, atraso = 38) => {
  await clicar(p, alvo);
  const l = alvo.filter({ visible: true }).first();
  const caixa = await l.boundingBox();
  const de = agora();
  await l.pressSequentially(texto, { delay: atraso });
  if (caixa) anotar({ tipo: "digitar", de, ate: agora(), x: caixa.x + Math.min(caixa.width / 2, 260), y: caixa.y + caixa.height / 2 });
};

/** Rola a janela até a posição, em passos suaves. */
export const rolar = async (p, ate, passos = 36) => {
  const de = agora();
  const inicio = await p.evaluate(() => scrollY);
  for (let i = 1; i <= passos; i++) {
    const k = i / passos;
    const suave = 1 - Math.pow(1 - k, 3);
    await p.evaluate((y) => scrollTo(0, y), inicio + (ate - inicio) * suave);
    await espera(30);
  }
  anotar({ tipo: "rolar", de, ate: agora() });
};

/** Rola até o elemento ficar a `margem` pixels do topo. */
export const rolarAte = async (p, alvo, margem = 140, passos = 36) => {
  const l = alvo.filter({ visible: true }).first();
  const y = await l.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  await rolar(p, Math.max(0, y - margem), passos);
};

/** Abre um item do menu lateral pelo texto exato. */
export const menu = (p, nome) =>
  clicar(p, p.locator("a", { hasText: new RegExp(`^\\s*${nome}\\s*$`) }));

/** Navegação pelo roteador do cliente, sem recarregar (o mock vive na aba). */
export const ir = async (p, caminho) => {
  await p.evaluate((c) => {
    history.pushState({}, "", c);
    dispatchEvent(new PopStateEvent("popstate"));
  }, caminho);
  await espera(1200);
};

export const entrar = async (p, url, email, senha) => {
  await p.goto(`${url}/entrar`);
  await p.getByLabel(/e-mail/i).waitFor();
  await p.getByLabel(/e-mail/i).fill(email);
  await p.getByLabel(/^senha/i).fill(senha);
  await p.getByRole("button", { name: "Entrar" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
  await espera(4000);
};
