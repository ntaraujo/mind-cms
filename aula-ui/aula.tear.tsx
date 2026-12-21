import { assert, choice, reply, test } from "@anomaly/tear/mbt";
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
import { Route as Aula } from "../../mind-cms/packages/ui/src/routes/_aluno/aulas.$aulaId";
import { Route as Aluno } from "../../mind-cms/packages/ui/src/routes/_aluno";

export default test({
  id: "navegacao-durante-conclusao",
  maxSteps: 8,
  hosts: {
    ui: browser({
      act: async (page, action) => {
        if (action.kind === "concluir")
          await page
            .getByRole("button", { name: "Marcar como concluída" })
            .click();
        if (action.kind === "proxima")
          await page.getByRole("link", { name: "Próxima aula" }).click();
        if (action.kind === "anterior")
          await page
            .getByRole("navigation", { name: "Aula anterior do curso" })
            .getByRole("link")
            .click();
      },
      observe: (page) =>
        page.evaluate(() => ({
          titulo: document.querySelector("h1")?.textContent,
          texto: document.body.innerText,
          concluir: [...document.querySelectorAll("button")].some(
            (b) =>
              b.textContent?.includes("Marcar como concluída") && !b.disabled,
          ),
        })),
    }),
  },
  services: ["api"],
  choices(w) {
    const s = w.snapshots.ui;
    const choices = [];
    if (s.concluir && s.titulo === "Aula A")
      choices.push(choice({ ui: { kind: "concluir" } }, 4));
    if (s.titulo === "Aula A")
      choices.push(choice({ ui: { kind: "proxima" } }, 3));
    if (s.titulo === "Aula B")
      choices.push(choice({ ui: { kind: "anterior" } }, 3));
    for (const call of w.calls)
      choices.push(
        choice(
          {
            api: {
              call: call.id,
              part: reply.json(200, {
                certificadosEmitidos: [{ tipo: "curso" }],
              }),
            },
          },
          2,
        ),
      );
    return choices;
  },
  act(w, a) {
    if ("ui" in a) w.hosts.ui.send(a.ui);
    else w.services.api.reply(a.api.call, a.api.part);
  },
  check(w) {
    assert(
      ["Aula A", "Aula B"].includes(w.snapshots.ui.titulo),
      "aula-montada",
    );
    if (w.snapshots.ui.titulo === "Aula B") {
      assert(
        !w.snapshots.ui.texto.includes("Você concluiu o curso."),
        "certificado-na-aula-correta",
      );
      assert(w.snapshots.ui.concluir, "outra-aula-nao-bloqueada");
    }
  },
});

export function mount(root, ctx) {
  const curso = {
    id: "curso-1",
    titulo: "Curso fictício",
    jornada: { pilar: "flow", nome: "Jornada fictícia", tema: "Tema" },
  };
  const cliente = {
    identidade: {
      sessaoAtual: async () => ({ papeis: ["aluno"] }),
      perfil: async () => ({ nome: "Estudante fictício" }),
    },
    notificacoes: {
      caixa: async () => ({ naoLidas: 0 }),
      acompanhar: async () =>
        (async function* () {
          await new Promise(() => {});
        })(),
    },
    conteudo: {
      aula: async ({ aulaId }) => ({
        aula: {
          id: aulaId,
          titulo: aulaId === "aula-a" ? "Aula A" : "Aula B",
          tipo: "texto",
          duracaoMinutos: 5,
          blocos: [],
        },
        curso,
        modulo: { posicao: 1, titulo: "Módulo" },
        anterior:
          aulaId === "aula-b" ? { id: "aula-a", titulo: "Aula A" } : null,
        proxima:
          aulaId === "aula-a" ? { id: "aula-b", titulo: "Aula B" } : null,
      }),
    },
    progresso: {
      daAula: async () => ({ tipo: "texto", situacao: "nao_iniciada" }),
      meu: async () => ({ reflexoes: [] }),
      concluirAulaTexto: async ({ aulaId }) =>
        (
          await fetch(`${ctx.urls.api}/concluir/${aulaId}`, { method: "POST" })
        ).json(),
    },
  };
  const raiz = createRootRoute({
    component: Outlet,
    beforeLoad: () => ({ cliente }),
  });
  const aluno = Aluno.update({ getParentRoute: () => raiz, id: "/_aluno" });
  const aula = Aula.update({
    getParentRoute: () => aluno,
    id: "/aulas/$aulaId",
    path: "/aulas/$aulaId",
  });
  const router = createRouter({
    routeTree: raiz.addChildren([aluno.addChildren([aula])]),
    history: createMemoryHistory({ initialEntries: ["/aulas/aula-a"] }),
  });
  createRoot(root).render(React.createElement(RouterProvider, { router }));
}
