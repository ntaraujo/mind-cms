import { assert, choice, reply, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import { PainelTutor } from "../../mind-cms/packages/ui/src/componentes/tutor";

export default test({
  id: "tutor-streaming",
  maxSteps: 5,
  cover: { "streaming-observado": 0, "resposta-observada": 0 },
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
      },
      observe: (page) =>
        page.evaluate(() => ({
          texto: document.body.innerText,
          pronto: document.body.innerText.includes(
            "Nomes, documentos e contatos são cobertos",
          ),
          dialogo: document.querySelector('[role="dialog"]') !== null,
        })),
    }),
  },
  services: ["api"],
  choices(w) {
    const a = [];
    const s = w.snapshots.ui;
    if (s.pronto && !s.texto.includes("Pergunta fictícia"))
      a.push(choice({ ui: { kind: "perguntar" } }));
    for (const call of w.calls)
      a.push(
        choice({
          api: {
            call: call.id,
            part: reply.json(200, {
              tipo: "concluida",
              conversaId: "00000000-0000-4000-8000-000000000001",
              respostaId: "00000000-0000-4000-8000-000000000002",
              desfecho: "resposta",
            }),
          },
        }),
      );
    return a;
  },
  act(w, action) {
    if ("ui" in action) w.hosts.ui.send(action.ui);
    else w.services.api.reply(action.api.call, action.api.part);
  },
  check(w) {
    if (w.calls.length > 0) {
      w.collect("streaming-observado");
      assert(
        w.snapshots.ui.texto.includes("O tutor está respondendo"),
        "streaming-visivel",
      );
    }
    if (w.snapshots.ui.texto.includes("Resposta fictícia"))
      w.collect("resposta-observada");
  },
});

export function mount(root, ctx) {
  const cliente = {
    tutor: {
      perguntar: async () =>
        (async function* () {
          const response = await fetch(`${ctx.urls.api}/resposta`, {
            method: "POST",
          });
          yield {
            tipo: "trecho",
            trecho: { texto: "Resposta fictícia", fontes: [] },
          };
          yield await response.json();
        })(),
    },
  };
  createRoot(root).render(
    <PainelTutor cliente={cliente} aulaId={null} conversaInicial={null} />,
  );
}
