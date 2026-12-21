import { assert, choice, reply, test } from "@anomaly/tear/mbt";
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
import { Route as Tutor } from "../../mind-cms/packages/ui/src/routes/_aluno/tutor";

export default test({
  id: "tutor-resposta-apos-navegacao",
  maxSteps: 4,
  state: () => ({ etapa: 0 }),
  cover: { "resposta-tardia-entregue": 0, "retorno-ao-tutor": 0 },
  hosts: {
    ui: browser({
      build: {
        command: [
          "bun",
          `${process.env.TEAR_LAB}/../mind-cms/packages/ui/node_modules/vite/bin/vite.js`,
          "build",
          "--config",
          `${process.env.TEAR_LAB}/tutor-ui/vite.config.mjs`,
        ],
      },
      initScript: `
        window.Worker = class extends EventTarget {
          postMessage(_message, ports) {
            const port = ports[0];
            port.onmessage = ({ data }) => {
              if (data.tipo === "carregar") port.postMessage({ tipo: "pronto", dispositivo: "wasm" });
              if (data.tipo === "detectar") port.postMessage({ tipo: "detectado", id: data.id, entidades: [] });
            };
            port.start();
          }
          terminate() {}
        };
      `,
      act: async (page, action) => {
        if (action.kind === "perguntar") {
          const campo = page.getByRole("textbox", {
            name: "Sua pergunta ao tutor",
          });
          await campo.fill("Pergunta fictícia");
          await campo.press("Enter");
        }
        if (action.kind === "inicio")
          await page.getByRole("link", { name: "Início" }).press("Enter");
        if (action.kind === "tutor")
          await page
            .getByRole("link", { name: "Tutor", exact: true })
            .press("Enter");
      },
      observe: (page) =>
        page.evaluate(() => ({
          texto: document.body.innerText,
          pronto: document.body.innerText.includes(
            "Nomes, documentos e contatos são cobertos",
          ),
        })),
    }),
  },
  services: ["api"],
  choices(w) {
    if (w.state.etapa === 0 && w.snapshots.ui.pronto)
      return [choice({ ui: { kind: "perguntar" } })];
    if (w.state.etapa === 1 && w.calls.length === 1)
      return [choice({ ui: { kind: "inicio" } })];
    if (w.state.etapa === 2 && w.calls.length === 1)
      return [
        choice({
          api: {
            call: w.calls[0].id,
            part: reply.json(200, {
              tipo: "concluida",
              conversaId: "00000000-0000-4000-8000-000000000001",
              respostaId: "00000000-0000-4000-8000-000000000002",
              desfecho: "resposta",
            }),
          },
        }),
      ];
    if (w.state.etapa === 3) return [choice({ ui: { kind: "tutor" } })];
    return [];
  },
  act(w, action) {
    w.state.etapa++;
    if ("ui" in action) w.hosts.ui.send(action.ui);
    else w.services.api.reply(action.api.call, action.api.part);
  },
  check(w) {
    if (w.state.etapa === 3) {
      w.collect("resposta-tardia-entregue");
      assert(
        w.snapshots.ui.texto.includes("Página inicial fictícia"),
        "permanece-na-pagina-atual",
      );
    }
    if (w.state.etapa === 4) {
      w.collect("retorno-ao-tutor");
      assert(
        w.snapshots.ui.texto.includes("Pergunte sobre as aulas do seu pacote."),
        "nova-montagem-sem-conversa-antiga",
      );
      assert(
        !w.snapshots.ui.texto.includes("Resposta fictícia tardia"),
        "resposta-tardia-nao-aparece",
      );
    }
  },
});

export function mount(root, ctx) {
  const cliente = {
    tutor: {
      historico: async () => [],
      perguntar: async () =>
        (async function* () {
          const response = await fetch(`${ctx.urls.api}/resposta`, {
            method: "POST",
          });
          yield {
            tipo: "trecho",
            trecho: { texto: "Resposta fictícia tardia", fontes: [] },
          };
          yield await response.json();
        })(),
    },
  };
  const raiz = createRootRoute({
    beforeLoad: () => ({ cliente }),
    component: () => (
      <>
        <nav>
          <Link to="/">Início</Link>
          <Link to="/tutor">Tutor</Link>
        </nav>
        <Outlet />
      </>
    ),
  });
  const tutor = Tutor.update({
    getParentRoute: () => raiz,
    id: "/tutor",
    path: "/tutor",
  });
  const indice = createRoute({
    getParentRoute: () => raiz,
    path: "/",
    component: () => <p>Página inicial fictícia</p>,
  });
  const router = createRouter({
    routeTree: raiz.addChildren([indice, tutor]),
    history: createMemoryHistory({ initialEntries: ["/tutor"] }),
  });
  createRoot(root).render(<RouterProvider router={router} />);
}
