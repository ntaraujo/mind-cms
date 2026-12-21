import { assert, choice, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "../../mind-cms/packages/ui/node_modules/@tanstack/react-router";
import { Route as Catalogo } from "../../mind-cms/packages/ui/src/routes/_aluno/catalogo";

export default test({
  id: "catalogo-resposta-tardia",
  maxSteps: 8,
  state: () => ({ saiuPendente: false, respostaTardia: false }),
  cover: { "resposta-depois-de-sair": 0 },
  hosts: {
    ui: browser({
      act: async (page, a) => {
        if (a.kind === "sair")
          await page.getByRole("link", { name: "Outra página" }).click();
        if (a.kind === "catalogo")
          await page
            .getByRole("link", { name: "Catálogo", exact: true })
            .click();
        if (a.kind === "responder")
          await page.evaluate(() => globalThis.responderCatalogo());
      },
      observe: (page) =>
        page.evaluate(() => ({
          text: document.body.innerText,
          path: globalThis.routerCatalogo.state.location.pathname,
          pendente: globalThis.catalogoPendente,
        })),
    }),
  },
  choices: (w) => {
    const s = w.snapshots.ui;
    const a = [];
    if (s.path === "/catalogo" || s.pendente)
      a.push(choice({ ui: { kind: "sair" } }));
    if (s.path === "/outra" && !s.pendente)
      a.push(choice({ ui: { kind: "catalogo" } }));
    if (s.pendente) a.push(choice({ ui: { kind: "responder" } }));
    return a;
  },
  act: (w, a) => {
    if (a.ui.kind === "sair" && w.snapshots.ui.pendente)
      w.state.saiuPendente = true;
    if (a.ui.kind === "responder" && w.state.saiuPendente)
      w.state.respostaTardia = true;
    w.hosts.ui.send(a.ui);
  },
  check: (w) => {
    const s = w.snapshots.ui;
    if (s.path === "/outra")
      assert(
        s.text.includes("Página diferente"),
        "resposta-nao-troca-pagina",
        JSON.stringify(s),
      );
    if (w.state.respostaTardia) w.collect("resposta-depois-de-sair");
  },
});

export function mount(root) {
  globalThis.catalogoPendente = false;
  const cliente = {
    conteudo: {
      catalogo: () =>
        new Promise((resolve) => {
          globalThis.catalogoPendente = true;
          globalThis.responderCatalogo = () => {
            globalThis.catalogoPendente = false;
            resolve({ jornadas: [] });
          };
        }),
    },
    progresso: { meu: async () => ({ cursos: [] }) },
    recomendacao: { ordemCatalogo: async () => ({ cursos: [] }) },
    eventosAoVivo: { agenda: async () => [] },
  };
  const raiz = createRootRoute({
    beforeLoad: () => ({ cliente }),
    component: () => (
      <>
        <nav>
          <Link to="/catalogo">Catálogo</Link>
          <Link to="/outra">Outra página</Link>
        </nav>
        <Outlet />
      </>
    ),
  });
  const catalogo = Catalogo.update({
    getParentRoute: () => raiz,
    id: "/catalogo",
    path: "/catalogo",
  });
  const outra = createRoute({
    getParentRoute: () => raiz,
    path: "/outra",
    component: () => <p>Página diferente</p>,
  });
  const router = createRouter({
    routeTree: raiz.addChildren([catalogo, outra]),
    history: createMemoryHistory({ initialEntries: ["/outra"] }),
  });
  globalThis.routerCatalogo = router;
  createRoot(root).render(<RouterProvider router={router} />);
}
