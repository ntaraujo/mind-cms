import { assert, choice, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "../../mind-cms/packages/ui/node_modules/@tanstack/react-router";
import { Route as Notificacoes } from "../../mind-cms/packages/ui/src/routes/_aluno/notificacoes";

export default test({
  id: "leitura-acao-em-ordens",
  maxSteps: 6,
  hosts: {
    ui: browser({
      act: async (page, a) => {
        if (a.kind === "ler")
          await page
            .getByRole("button", { name: "Marcar como lida", exact: true })
            .click();
        if (a.kind === "confirmar")
          await page
            .getByRole("button", { name: "Confirmar presença" })
            .click();
        if (a.kind === "entregar-leitura")
          await page.click("#entregar-leitura");
      },
      observe: (page) =>
        page.evaluate(() => ({
          texto: document.body.innerText,
          leituraPendente:
            document.querySelector("#entregar-leitura").dataset.pendente ===
            "sim",
          confirmou:
            document.querySelector("#entregar-leitura").dataset.confirmou ===
            "sim",
        })),
    }),
  },
  choices: (w) => {
    const s = w.snapshots.ui;
    const a = [];
    if (s.texto.includes("Marcar como lida") && !s.leituraPendente)
      a.push(choice({ ui: { kind: "ler" } }));
    if (s.texto.includes("Confirmar presença") && !s.confirmou)
      a.push(choice({ ui: { kind: "confirmar" } }));
    if (s.leituraPendente) a.push(choice({ ui: { kind: "entregar-leitura" } }));
    return a;
  },
  act: (w, a) => w.hosts.ui.send(a.ui),
  check: (w) => {
    const s = w.snapshots.ui;
    if (s.confirmou)
      assert(
        !s.texto.includes("Confirmar presença"),
        "presenca-confirmada-continua-sem-acao",
      );
  },
});

export function mount(root) {
  const item = {
    id: "n-1",
    tipo: "evento",
    titulo: "Encontro fictício",
    texto: "Aviso",
    criadaEm: "2026-12-20T12:00:00.000Z",
    lidaEm: null,
    destino: { tipo: "evento", eventoId: "e-1" },
    acaoRapida: { tipo: "confirmar_presenca", eventoId: "e-1" },
  };
  let atual = item;
  let entregar = null;
  const controle = document.createElement("button");
  controle.id = "entregar-leitura";
  controle.textContent = "Entregar resposta pendente";
  controle.dataset.pendente = "nao";
  controle.dataset.confirmou = "nao";
  controle.onclick = () => {
    controle.dataset.pendente = "nao";
    entregar();
  };
  document.body.appendChild(controle);
  const cliente = {
    notificacoes: {
      caixa: async () => ({
        itens: [atual],
        naoLidas: atual.lidaEm === null ? 1 : 0,
      }),
      acompanhar: async function* (_, { signal }) {
        await new Promise((resolve) =>
          signal.addEventListener("abort", resolve, { once: true }),
        );
      },
      marcarLida: async () => {
        atual = { ...atual, lidaEm: "2026-12-20T12:01:00.000Z" };
        const resposta = atual;
        controle.dataset.pendente = "sim";
        return await new Promise((resolve) => {
          entregar = () => resolve(resposta);
        });
      },
      acaoRapida: async () => {
        atual = {
          ...atual,
          lidaEm: "2026-12-20T12:02:00.000Z",
          acaoRapida: null,
        };
        controle.dataset.confirmou = "sim";
        return atual;
      },
    },
  };
  const raiz = createRootRoute({
    component: Outlet,
    beforeLoad: () => ({ cliente }),
  });
  const rota = Notificacoes.update({
    getParentRoute: () => raiz,
    id: "/notificacoes",
    path: "/notificacoes",
  });
  const router = createRouter({
    routeTree: raiz.addChildren([rota]),
    history: createMemoryHistory({ initialEntries: ["/notificacoes"] }),
  });
  createRoot(root).render(<RouterProvider router={router} />);
}
