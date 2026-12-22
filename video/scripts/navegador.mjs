// Ajudantes de gravação de tela com Playwright, usados pelo anúncio.

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cursor visível: o vídeo do navegador não mostra o ponteiro do sistema. */
export const cursor = () => {
  const montar = () => {
    if (document.getElementById("video-cursor")) return;
    const c = document.createElement("div");
    c.id = "video-cursor";
    c.style.cssText =
      "position:fixed;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;" +
      "background:rgba(255,112,87,.28);border:2px solid #ff7057;z-index:2147483647;pointer-events:none;" +
      "transition:transform .14s cubic-bezier(.22,1,.36,1);transform:translate(-100px,-100px)";
    document.documentElement.appendChild(c);
    let x = -100;
    let y = -100;
    addEventListener("mousemove", (e) => {
      x = e.clientX;
      y = e.clientY;
      c.style.transform = `translate(${x}px,${y}px)`;
    }, true);
    addEventListener("mousedown", () => { c.style.transform = `translate(${x}px,${y}px) scale(.65)`; }, true);
    addEventListener("mouseup", () => { c.style.transform = `translate(${x}px,${y}px)`; }, true);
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
    await p.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2, { steps: passos });
    await espera(180);
  }
  await l.click();
};

export const digitar = async (p, alvo, texto, atraso = 38) => {
  await clicar(p, alvo);
  await alvo.filter({ visible: true }).first().pressSequentially(texto, { delay: atraso });
};

/** Rola a janela até a posição, em passos suaves. */
export const rolar = async (p, ate, passos = 36) => {
  const inicio = await p.evaluate(() => scrollY);
  for (let i = 1; i <= passos; i++) {
    const k = i / passos;
    const suave = 1 - Math.pow(1 - k, 3);
    await p.evaluate((y) => scrollTo(0, y), inicio + (ate - inicio) * suave);
    await espera(30);
  }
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
