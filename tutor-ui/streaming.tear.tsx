import { assert, choice, reply, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import { PainelTutor } from "../../mind-cms/packages/ui/src/componentes/tutor";
import { Button } from "../../mind-cms/packages/ui/src/componentes/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../mind-cms/packages/ui/src/componentes/ui/sheet";

export default test({
  id: "tutor-fechar-streaming",
  maxSteps: 8,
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
            .getByRole("button", { name: "Perguntar ao tutor sobre esta aula" })
            .click();
        if (action.kind === "perguntar") {
          await page
            .getByRole("textbox", { name: "Sua pergunta ao tutor" })
            .fill("Pergunta fictícia sobre a aula");
          await page
            .getByRole("button", { name: "Perguntar", exact: true })
            .click();
        }
        if (action.kind === "fechar") await page.keyboard.press("Escape");
      },
      observe: (page) =>
        page.evaluate(() => ({
          aberto: document.querySelector('[role="dialog"]') !== null,
          texto: document.body.innerText,
          enviar: [...document.querySelectorAll("button")].some(
            (b) => b.textContent.trim() === "Perguntar" && !b.disabled,
          ),
          pronto: document.body.innerText.includes(
            "Nomes, documentos e contatos são cobertos",
          ),
        })),
    }),
  },
  services: ["api"],
  choices(w) {
    const a = [];
    const s = w.snapshots.ui;
    if (!s.aberto) a.push(choice({ ui: { kind: "abrir" } }, 1));
    if (s.aberto && s.pronto && !s.texto.includes("Pergunta fictícia"))
      a.push(choice({ ui: { kind: "perguntar" } }, 2));
    if (s.aberto && s.texto.includes("Pergunta fictícia"))
      a.push(choice({ ui: { kind: "fechar" } }, 2));
    for (const call of w.calls) {
      a.push(
        choice(
          {
            api: {
              call: call.id,
              part: reply.json(200, {
                tipo: "concluida",
                conversaId: "00000000-0000-4000-8000-000000000001",
                respostaId: "00000000-0000-4000-8000-000000000002",
                desfecho: "resposta",
              }),
            },
          },
          1,
        ),
      );
    }
    return a;
  },
  act(w, action) {
    if ("ui" in action) w.hosts.ui.send(action.ui);
    else w.services.api.reply(action.api.call, action.api.part);
  },
  check(w) {
    if (
      w.snapshots.ui.aberto &&
      w.snapshots.ui.texto.includes("Pergunta fictícia")
    ) {
      assert(!w.snapshots.ui.enviar, "envio-bloqueado-durante-streaming");
    }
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
    <Sheet>
      <SheetTrigger asChild>
        <Button>Perguntar ao tutor sobre esta aula</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Tutor</SheetTitle>
          <SheetDescription>Com aula fictícia como contexto.</SheetDescription>
        </SheetHeader>
        <PainelTutor
          cliente={cliente}
          aulaId="00000000-0000-4000-8000-000000000003"
          conversaInicial={null}
        />
      </SheetContent>
    </Sheet>,
  );
}
