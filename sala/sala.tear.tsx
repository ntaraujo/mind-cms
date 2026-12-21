import { assert, choice, env, test } from "@anomaly/tear/mbt";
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
import { Route as Sala } from "../../mind-cms/packages/ui/src/routes/sala";

export default test({
  id: "sala-aberta-antes",
  maxSteps: 1,
  hosts: {
    ui: browser({
      act: async () => {},
      observe: (page) =>
        page.evaluate(() => ({
          text: document.body.innerText,
          qr:
            document.querySelector(
              'img[alt="QR de presença da sessão Sessão fictícia"]',
            ) !== null,
        })),
    }),
  },
  choices: () => [choice(env.advance(2000))],
  check: (w) => {
    if (w.step > 0) {
      assert(
        !w.snapshots.ui.text.includes("Nenhuma sessão presencial agora"),
        "sessao-aparece-ao-iniciar",
      );
      assert(w.snapshots.ui.qr, "qr-aparece-ao-iniciar");
    }
  },
});

export function mount(root) {
  const inicio = Date.now() + 1000;
  const fim = inicio + 5000;
  const sessao = {
    id: "sala-1",
    titulo: "Sessão fictícia",
    sala: "Sala fictícia",
    inicio: new Date(inicio).toISOString(),
    fim: new Date(fim).toISOString(),
  };
  const cliente = {
    identidade: { sessaoAtual: async () => ({ papeis: ["plataforma"] }) },
    eventosAoVivo: {
      agenda: async () => [{ id: "evento-1" }],
      detalhe: async () => ({ titulo: "Evento fictício", sessoes: [sessao] }),
      qrSala: async () => ({
        codigoQr: "ficticio",
        expiraEm: new Date(fim).toISOString(),
      }),
    },
  };
  const raiz = createRootRoute({
    component: Outlet,
    beforeLoad: () => ({ cliente }),
  });
  const sala = Sala.update({
    getParentRoute: () => raiz,
    id: "/sala",
    path: "/sala",
  });
  const router = createRouter({
    routeTree: raiz.addChildren([sala]),
    history: createMemoryHistory({ initialEntries: ["/sala"] }),
  });
  createRoot(root).render(<RouterProvider router={router} />);
}
