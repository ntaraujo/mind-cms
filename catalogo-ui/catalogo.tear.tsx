import { assert, choice, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "../../mind-cms/packages/ui/node_modules/@tanstack/react-router";
import { Route as Catalogo } from "../../mind-cms/packages/ui/src/routes/_aluno/catalogo";

export default test({
  id: "catalogo-filtros",
  bug: "titulo-incorreto",
  maxSteps: 12,
  hosts: {
    ui: browser({
      act: async (page, action) => {
        if (action.kind === "busca") await page.fill("#busca", action.value);
        if (action.kind === "rapido") {
          await page.fill("#busca", "foco");
          await page.fill("#busca", "pressao");
          await page.fill("#busca", "");
        }
        if (action.kind === "pilares-rapido") {
          await page.getByRole("radio", { name: "Flow", exact: true }).click();
          await page.getByRole("radio", { name: "Focus", exact: true }).click();
          await page.getByRole("radio", { name: "Todas", exact: true }).click();
        }
        if (action.kind === "pilar")
          await page
            .getByRole("radio", { name: action.value, exact: true })
            .click();
        if (action.kind === "limpar")
          await page.getByRole("button", { name: "Limpar filtros" }).click();
        if (action.kind === "abrir")
          await page
            .getByRole("link", { name: "Ver a jornada" })
            .first()
            .click();
        if (action.kind === "voltar")
          await page
            .getByRole("button", { name: "Voltar ao catálogo" })
            .click();
      },
      observe: (page) =>
        page.evaluate(() => ({
          input: document.querySelector("#busca")?.value,
          selected: document
            .querySelector('[role="radio"][data-state="on"]')
            ?.textContent?.trim(),
          titles: Array.from(document.querySelectorAll("article h3")).map(
            (el) => el.textContent,
          ),
          empty: document.body.innerText.includes(
            "Nenhum curso com esse filtro",
          ),
          detail: document.body.innerText.includes("Voltar ao catálogo"),
          search: globalThis.catalogoRouter.state.location.search,
        })),
    }),
  },
  choices: (w) => {
    const s = w.snapshots.ui;
    if (s.detail) return [choice({ ui: { kind: "voltar" } })];
    if (s.input === undefined) return [];
    const actions = [
      ...["", "foco", "pressao", "inexistente"].map((value) =>
        choice({ ui: { kind: "busca", value } }),
      ),
      ...["Todas", "Flow", "Focus"].map((value) =>
        choice({ ui: { kind: "pilar", value } }),
      ),
      choice({ ui: { kind: "rapido" } }),
      choice({ ui: { kind: "pilares-rapido" } }),
    ];
    if (s.empty) actions.push(choice({ ui: { kind: "limpar" } }));
    if (s.titles.length) actions.push(choice({ ui: { kind: "abrir" } }));
    return actions;
  },
  act: (w, action) => w.hosts.ui.send(action.ui),
  check: (w) => {
    const s = w.snapshots.ui;
    if (s.input === undefined || s.detail) return;
    const query = s.input
      .trim()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();
    assert(
      (s.search.busca || "") === s.input,
      "url-acompanha-busca",
      JSON.stringify(s),
    );
    assert(
      (s.search.pilar || "todas") === s.selected.toLowerCase(),
      "url-acompanha-pilar",
      JSON.stringify(s),
    );
    const data = [
      { titulo: "Pressão e calma", pilar: "Flow" },
      { titulo: "Foco sustentável", pilar: "Focus" },
    ];
    const expected = data
      .filter(
        (item) =>
          (s.selected === "Todas" || item.pilar === s.selected) &&
          item.titulo
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .toLowerCase()
            .includes(query),
      )
      .map((item) => item.titulo);
    assert(
      JSON.stringify(s.titles) === JSON.stringify(expected),
      "resultados-conferem-com-filtros",
      JSON.stringify({ s, expected }),
    );
  },
});

export function mount(root, ctx) {
  const jornadas = [
    {
      jornada: {
        id: "flow",
        pilar: "flow",
        nome: "Flow",
        tema: "Você",
        descricao: "Jornada Flow",
      },
      cursos: [
        {
          id: "a",
          titulo:
            ctx.bug === "titulo-incorreto"
              ? "Título incorreto"
              : "Pressão e calma",
          subtitulo: "",
          duracaoMinutos: 10,
          totalAulas: 1,
          tipos: ["texto"],
          encontro: null,
        },
      ],
    },
    {
      jornada: {
        id: "focus",
        pilar: "focus",
        nome: "Focus",
        tema: "Trabalho",
        descricao: "Jornada Focus",
      },
      cursos: [
        {
          id: "b",
          titulo: "Foco sustentável",
          subtitulo: "",
          duracaoMinutos: 10,
          totalAulas: 1,
          tipos: ["texto"],
          encontro: null,
        },
      ],
    },
  ];
  const cliente = {
    conteudo: { catalogo: async () => ({ jornadas }) },
    progresso: { meu: async () => ({ cursos: [] }) },
    recomendacao: {
      ordemCatalogo: async () => ({
        cursos: [{ cursoId: "a" }, { cursoId: "b" }],
      }),
    },
    eventosAoVivo: { agenda: async () => [] },
  };
  const raiz = createRootRoute({
    component: Outlet,
    beforeLoad: () => ({ cliente }),
  });
  const catalogo = Catalogo.update({
    getParentRoute: () => raiz,
    id: "/catalogo",
    path: "/catalogo",
  });
  const detalhe = createRoute({
    getParentRoute: () => raiz,
    path: "/jornadas/$jornadaId",
    component: () => (
      <button onClick={() => router.history.back()}>Voltar ao catálogo</button>
    ),
  });
  const router = createRouter({
    routeTree: raiz.addChildren([catalogo, detalhe]),
    history: createMemoryHistory({ initialEntries: ["/catalogo"] }),
  });
  globalThis.catalogoRouter = router;
  createRoot(root).render(<RouterProvider router={router} />);
}
