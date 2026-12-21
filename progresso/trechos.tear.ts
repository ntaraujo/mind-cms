import { assert, choice, host, test } from "@anomaly/tear/mbt";
import {
  consolidarTrechos,
  segundosAssistidos,
} from "../../mind-cms/packages/servidor/modulos/progresso/dominio";

type Trecho = { inicioSegundos: number; fimSegundos: number };
type Acao = { inicioSegundos: number; fimSegundos: number };
type App = { trechos: Trecho[]; vistos: boolean[]; bug: boolean };

const progresso = host<App, Acao, null, App>({
  open: (ctx) => ({
    trechos: [],
    vistos: Array(10).fill(false),
    bug: ctx.bug === "ignorar-trecho",
  }),
  act: (app, acao) => {
    app.trechos = consolidarTrechos(app.trechos, app.bug ? [] : [acao], 10);
    for (let i = acao.inicioSegundos; i < Math.min(acao.fimSegundos, 10); i++)
      app.vistos[i] = true;
    return null;
  },
  observe: (app) => app,
});

export default test({
  id: "trechos-reais",
  bug: "ignorar-trecho",
  maxSteps: 12,
  hosts: { progresso },
  choices: () => [
    choice({ inicioSegundos: 0, fimSegundos: 2 }),
    choice({ inicioSegundos: 1, fimSegundos: 5 }),
    choice({ inicioSegundos: 4, fimSegundos: 8 }),
    choice({ inicioSegundos: 8, fimSegundos: 13 }),
    choice({ inicioSegundos: 10, fimSegundos: 12 }),
  ],
  act: (w, acao) => w.hosts.progresso.send(acao),
  check: (w) => {
    const { trechos, vistos } = w.snapshots.progresso;
    assert(
      segundosAssistidos(trechos) === vistos.filter(Boolean).length,
      "duracao-unica",
    );
    assert(
      trechos.every(
        (t, i) =>
          t.inicioSegundos < t.fimSegundos &&
          t.fimSegundos <= 10 &&
          (i === 0 || trechos[i - 1].fimSegundos < t.inicioSegundos),
      ),
      "intervalos-normalizados",
    );
    assert(
      vistos.every(
        (v, i) =>
          v === trechos.some((t) => t.inicioSegundos <= i && i < t.fimSegundos),
      ),
      "cobertura-preservada",
    );
  },
});
