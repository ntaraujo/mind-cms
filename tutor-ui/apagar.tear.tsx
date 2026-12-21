import { assert, choice, reply, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import { PainelTutor } from "../../mind-cms/packages/ui/src/componentes/tutor";

export default test({
  id: "tutor-apagar-pendente",
  maxSteps: 4,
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
        if (action.kind === "abrir")
          await page
            .getByRole("button", { name: "Apagar conversa" })
            .press("Enter");
        if (action.kind === "confirmar")
          await page
            .getByRole("dialog")
            .getByRole("button", { name: "Apagar conversa" })
            .press("Enter");
      },
      observe: (page) =>
        page.evaluate(() => ({
          dialogo: document.querySelector('[role="dialog"]') !== null,
        })),
    }),
  },
  services: ["api"],
  choices(w) {
    const opcoes = [];
    if (!w.snapshots.ui.dialogo) opcoes.push(choice({ ui: { kind: "abrir" } }));
    if (w.snapshots.ui.dialogo)
      opcoes.push(choice({ ui: { kind: "confirmar" } }));
    return opcoes;
  },
  act(w, action) {
    w.hosts.ui.send(action.ui);
  },
  check(w) {
    assert(
      w.calls.length <= 1,
      "um-apagamento-por-confirmacao-pendente",
      `Pedidos simultâneos: ${w.calls.length}`,
    );
  },
});

export function mount(root, ctx) {
  const cliente = {
    tutor: {
      apagarConversa: async () => {
        const resposta = await fetch(`${ctx.urls.api}/apagar`, {
          method: "POST",
        });
        return resposta.json();
      },
    },
  };
  const conversaInicial = {
    id: "00000000-0000-4000-8000-000000000001",
    respostas: [],
  };
  createRoot(root).render(
    <PainelTutor
      cliente={cliente}
      aulaId={null}
      conversaInicial={conversaInicial}
    />,
  );
}
