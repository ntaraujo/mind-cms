import { assert, choice, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import { ORPCError } from "../../mind-cms/packages/ui/node_modules/@orpc/client";
import { PainelTutor } from "../../mind-cms/packages/ui/src/componentes/tutor";

export default test({
  id: "revisao-apagamento",
  maxSteps: 6,
  state: () => ({ etapa: 0, resultado: "" }),
  cover: {
    sucesso: 0,
    retencao: 0,
    NAO_AUTENTICADO: 0,
    SEM_PERMISSAO: 0,
    NAO_ENCONTRADO: 0,
    ENTRADA_INVALIDA: 0,
    CONFLITO: 0,
    excecao: 0,
  },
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
        if (action.kind === "digitar") {
          const campo = page.getByRole("textbox", {
            name: "Sua pergunta ao tutor",
          });
          await campo.fill("Pergunta fictícia");
          await campo.press("Enter");
          return;
        }
        await page.evaluate((kind) => {
          if (
            kind === "abrir" ||
            kind === "confirmar" ||
            kind === "repetir" ||
            kind === "manter"
          ) {
            const area =
              kind === "abrir"
                ? document
                : document.querySelector('[role="dialog"]');
            if (area === null) throw new Error("Diálogo ausente");
            const nome = kind === "manter" ? "Manter" : "Apagar conversa";
            const button = [...area.querySelectorAll("button")].find(
              (b) => b.textContent.trim() === nome,
            );
            if (
              !(button instanceof HTMLButtonElement) ||
              button.getClientRects().length === 0
            )
              throw new Error("Botão indisponível");
            if (kind === "repetir") {
              if (!button.disabled) button.click();
            } else {
              if (button.disabled) throw new Error("Botão desabilitado");
              button.click();
            }
          } else window.ensaio.terminar(kind);
        }, action.kind);
      },
      observe: (page) =>
        page.evaluate(() => ({
          texto: document.body.innerText,
          perguntas: window.ensaio.perguntas(),
          chamadas: window.ensaio.chamadas(),
          alerta: [...document.querySelectorAll('[role="alert"]')]
            .map((elemento) => elemento.textContent)
            .join(" "),
          dialogo: document.querySelector('[role="dialog"]') !== null,
        })),
    }),
  },
  choices(w) {
    const steps = ["abrir", "confirmar", "repetir", "manter", "digitar"];
    if (w.state.etapa < 5)
      return [choice({ ui: { kind: steps[w.state.etapa] } })];
    return [
      "sucesso",
      "retencao",
      "NAO_AUTENTICADO",
      "SEM_PERMISSAO",
      "NAO_ENCONTRADO",
      "ENTRADA_INVALIDA",
      "CONFLITO",
      "excecao",
    ].map((kind) => choice({ ui: { kind } }));
  },
  act(w, action) {
    w.state.etapa++;
    if (w.state.etapa === 6) w.state.resultado = action.ui.kind;
    w.hosts.ui.send(action.ui);
  },
  check(w) {
    const s = w.snapshots.ui;
    if (w.state.etapa >= 3)
      assert(s.chamadas === 1, "sem-apagamento-duplicado");
    if (w.state.etapa >= 5)
      assert(s.perguntas === 0, "enter-nao-envia-durante-apagamento");
    if (w.state.etapa === 6) {
      w.collect(w.state.resultado);
      assert(
        !s.alerta.includes("dados fictícios de erro"),
        "erro-interno-nao-exposto",
      );
      if (w.state.resultado === "sucesso" || w.state.resultado === "retencao") {
        assert(
          !s.texto.includes("Histórico fictício"),
          "resposta-remove-historico",
        );
        if (w.state.resultado === "retencao")
          assert(
            s.alerta.includes("cancelamento da retenção"),
            "falha-retencao-visivel",
          );
      } else {
        assert(
          s.texto.includes("Histórico fictício"),
          "falha-mantem-historico",
        );
        const mensagens = {
          NAO_AUTENTICADO: "sessão expirou",
          SEM_PERMISSAO: "sem permissão",
          NAO_ENCONTRADO: "não foi encontrada",
          ENTRADA_INVALIDA: "pedido de exclusão é inválido",
          CONFLITO: "conflito",
          excecao: "não foi possível confirmar",
        };
        assert(
          s.alerta.toLowerCase().includes(mensagens[w.state.resultado]),
          "classificacao-visivel",
          s.alerta,
        );
      }
    }
  },
});

export function mount(root) {
  let resolver;
  let rejeitar;
  let chamadas = 0;
  let perguntas = 0;
  const cliente = {
    tutor: {
      apagarConversa: () => {
        chamadas++;
        return new Promise((resolve, reject) => {
          resolver = resolve;
          rejeitar = reject;
        });
      },
      perguntar: async () => {
        perguntas++;
        return (async function* () {})();
      },
    },
  };
  window.ensaio = {
    chamadas: () => chamadas,
    perguntas: () => perguntas,
    terminar: (kind) => {
      if (kind === "sucesso") resolver({ agenda: "cancelada" });
      if (kind === "retencao") resolver({ agenda: "falhou" });
      if (kind === "excecao") rejeitar(new Error("dados fictícios de erro"));
      if (kind !== "sucesso" && kind !== "retencao" && kind !== "excecao")
        rejeitar(
          new ORPCError(kind, {
            defined: true,
            message: "dados fictícios de erro",
          }),
        );
    },
  };
  const conversaInicial = {
    id: "00000000-0000-4000-8000-000000000001",
    respostas: [
      {
        id: "00000000-0000-4000-8000-000000000002",
        pergunta: "Histórico fictício",
        trechos: [{ texto: "Resposta fictícia", fontes: [] }],
        desfecho: "resposta",
        respondidaEm: "2026-01-01T00:00:00.000Z",
        avaliacao: null,
      },
    ],
  };
  createRoot(root).render(
    React.createElement(PainelTutor, {
      cliente,
      aulaId: null,
      conversaInicial,
    }),
  );
}
