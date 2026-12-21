import { createRequire } from "node:module";
import { assert, choice, host, test } from "@anomaly/tear/mbt";
import {
  decidirAvancoVideo,
  decidirConclusaoAula,
} from "../../mind-cms/packages/servidor/modulos/progresso/avanco";

const require = createRequire(
  new URL("../../mind-cms/packages/servidor/package.json", import.meta.url),
);
const { Effect } = require("effect");

type Trecho = { inicioSegundos: number; fimSegundos: number };
type Estado = {
  situacao: "nao_iniciada" | "em_andamento" | "concluida";
  trechos: Trecho[];
  vistos: boolean[];
  concluiu: number;
  iniciou: number;
};
type Acao =
  { tipo: "video"; inicio: number; fim: number } | { tipo: "concluir" };

const progresso = host<Estado, Acao, null, Estado>({
  open: () => ({
    situacao: "nao_iniciada",
    trechos: [],
    vistos: Array(10).fill(false),
    concluiu: 0,
    iniciou: 0,
  }),
  act: async (app, acao) => {
    const decisao =
      acao.tipo === "video"
        ? await Effect.runPromise(
            decidirAvancoVideo(app, {
              trechos: [{ inicioSegundos: acao.inicio, fimSegundos: acao.fim }],
              posicaoSegundos: acao.fim,
              duracaoSegundos: 10,
              limite: 0.8,
            }),
          )
        : await Effect.runPromise(decidirConclusaoAula(app.situacao));
    if (acao.tipo === "video") {
      app.trechos = decisao.trechos;
      for (let i = acao.inicio; i < Math.min(acao.fim, 10); i++)
        app.vistos[i] = true;
    }
    app.situacao = decisao.situacao;
    app.iniciou += Number(decisao.iniciou);
    app.concluiu += Number(decisao.concluiu);
    return null;
  },
  observe: (app) => app,
});

export default test({
  id: "avanco-real",
  maxSteps: 12,
  hosts: { progresso },
  choices: () => [
    choice({ tipo: "video", inicio: 0, fim: 2 }),
    choice({ tipo: "video", inicio: 1, fim: 5 }),
    choice({ tipo: "video", inicio: 4, fim: 8 }),
    choice({ tipo: "video", inicio: 8, fim: 13 }),
    choice({ tipo: "concluir" }),
  ],
  act: (w, acao) => w.hosts.progresso.send(acao),
  check: (w) => {
    const app = w.snapshots.progresso;
    assert(
      app.iniciou === (app.situacao === "nao_iniciada" ? 0 : 1),
      "inicia-uma-vez",
    );
    assert(app.concluiu <= 1, "conclui-uma-vez");
    assert(
      (app.situacao === "concluida") === (app.concluiu === 1),
      "conclusao-permanente",
    );
    assert(
      app.vistos.filter(Boolean).length < 8 || app.situacao === "concluida",
      "limite-conclui",
    );
  },
});
