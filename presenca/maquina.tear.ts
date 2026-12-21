import { choice, expect, host, test } from "@anomaly/tear/mbt";
import { Effect } from "effect";
import { iniciarPresenca } from "../../mind-cms/packages/servidor/modulos/eventos-ao-vivo/presenca.ts";

type Acao = { op: "inserida" | "existente" | "complementada" | "inalterada" };

const maquina = host({
  open: () => ({ caminhos: [] as string[] }),
  act: async (app, acao: Acao) => {
    const inicial = iniciarPresenca();
    if (acao.op === "inserida") {
      const etapa = await Effect.runPromise(inicial.inserida());
      await Effect.runPromise(etapa.publicada());
    } else if (acao.op === "existente") {
      const etapa = await Effect.runPromise(inicial.existente());
      await Effect.runPromise(etapa.consultada());
    } else {
      const etapa = await Effect.runPromise(inicial.existenteComDuracao());
      if (acao.op === "complementada") {
        await Effect.runPromise(etapa.complementada());
      } else {
        const consulta = await Effect.runPromise(etapa.inalterada());
        await Effect.runPromise(consulta.consultada());
      }
    }
    app.caminhos.push(acao.op);
    return acao.op;
  },
  observe: (app) => ({ caminhos: app.caminhos }),
});

export default test({
  id: "fases-presenca",
  maxSteps: 10,
  concurrency: 2,
  hosts: { maquina },
  state: () => ({ enviadas: 0 }),
  choices: () => [
    choice<Acao>({ op: "inserida" }),
    choice<Acao>({ op: "existente" }),
    choice<Acao>({ op: "complementada" }),
    choice<Acao>({ op: "inalterada" }),
  ],
  act: (w, acao) => {
    w.state.enviadas += 1;
    w.hosts.maquina.send(acao);
  },
  check: (w) => {
    expect(
      w.snapshots.maquina.caminhos.length,
      "cada-tentativa-termina",
    ).toEqual(w.state.enviadas);
  },
});
