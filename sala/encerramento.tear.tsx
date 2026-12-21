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
  id: "sala-encerrada",
  maxSteps: 1,
  hosts: {
    ui: browser({
      act: async () => {},
      observe: (page) => page.evaluate(() => document.body.innerText),
    }),
  },
  choices: () => [choice(env.advance(2000))],
  check: (w) => {
    if (w.step > 0) {
      assert(
        !w.snapshots.ui.includes("Não conseguimos mostrar o QR"),
        "sem-erro-apos-encerrar",
      );
      assert(
        w.snapshots.ui.includes("Nenhuma sessão presencial agora"),
        "sessao-desaparece-ao-encerrar",
      );
    }
  },
});

export function mount(root) {
  const inicio = Date.now() - 1000;
  const fim = Date.now() + 1000;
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
      qrSala: async () => {
        if (Date.now() >= fim)
          throw new Error(
            "O QR da sala só existe no horário da sessão presencial",
          );
        return { codigoQr: "ficticio", expiraEm: new Date(fim).toISOString() };
      },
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
