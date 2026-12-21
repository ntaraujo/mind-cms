import { assert, choice, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import { PainelTutor } from "../../mind-cms/packages/ui/src/componentes/tutor";

export default test({
  id: "tutor-apagar-local",
  maxSteps: 5,
  state: () => ({ etapa: 0 }),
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
        await page.evaluate((kind) => {
          if (kind === "abrir" || kind === "confirmar") {
            const area =
              kind === "abrir"
                ? document
                : document.querySelector('[role="dialog"]');
            if (area === null) throw new Error("Diálogo ausente");
            const button = [...area.querySelectorAll("button")].find(
              (b) => b.textContent.trim() === "Apagar conversa",
            );
            if (
              !(button instanceof HTMLButtonElement) ||
              button.getClientRects().length === 0
            )
              throw new Error("Botão indisponível");
            if (!button.disabled) button.click();
          } else {
            if (kind === "sucesso") window.ensaio.resolver(0, "cancelada");
          }
        }, action.kind);
      },
      observe: (page) =>
        page.evaluate(() => ({
          texto: document.body.innerText,
          chamadas: window.ensaio.chamadas(),
          aberto: document.querySelector('[role="dialog"]') !== null,
        })),
    }),
  },
  choices(w) {
    const steps = ["abrir", "confirmar", "confirmar", "sucesso", "falha"];
    return [choice({ ui: { kind: steps[w.state.etapa] } })];
  },
  act(w, action) {
    w.state.etapa++;
    w.hosts.ui.send(action.ui);
  },
  check(w) {
    if (w.state.etapa === 3)
      assert(
        w.snapshots.ui.chamadas === 1,
        "uma-chamada",
        `observadas ${w.snapshots.ui.chamadas}`,
      );
    if (w.state.etapa === 5)
      assert(
        !w.snapshots.ui.texto.includes("Ela continua guardada"),
        "apagamento-confirmado-sem-aviso-contraditorio",
      );
  },
});

export function mount(root) {
  const pendentes = [];
  const cliente = {
    tutor: {
      apagarConversa: () => new Promise((resolve) => pendentes.push(resolve)),
    },
  };
  window.ensaio = {
    chamadas: () => pendentes.length,
    resolver: (indice, agenda) => pendentes[indice]({ agenda }),
  };
  const conversaInicial = {
    id: "00000000-0000-4000-8000-000000000001",
    respostas: [
      {
        id: "00000000-0000-4000-8000-000000000002",
        pergunta: "Pergunta fictícia",
        trechos: [{ texto: "Resposta fictícia", fontes: [] }],
        desfecho: "resposta",
        respondidaEm: "2026-01-01T00:00:00.000Z",
        avaliacao: null,
      },
    ],
  };
  createRoot(root).render(
    <PainelTutor
      cliente={cliente}
      aulaId={null}
      conversaInicial={conversaInicial}
    />,
  );
}
