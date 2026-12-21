import { createRequire } from "node:module";
import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { executarPublicacao } from "../../mind-cms/packages/servidor/modulos/conteudo/publicacao";

const require = createRequire(
  new URL("../../mind-cms/package.json", import.meta.url),
);
const { Effect } = require("effect");

type Acao = { publicada: boolean; falha: "nenhuma" | "persistir" | "evento" };
type Resultado = { acao: Acao; passos: string[]; resultado: string };
type Instancia = { resultados: Resultado[]; defeito: boolean };

const publicacao = host<Instancia, Acao, Resultado, Instancia>({
  open: (ctx) => ({
    resultados: [],
    defeito: ctx.bug === "persistencia-omitida",
  }),
  act: async (instancia, acao) => {
    const passos: string[] = [];
    const persistir = Effect.gen(function* () {
      passos.push("persistir");
      if (acao.falha === "persistir") yield* Effect.fail("falha-persistir");
    });
    const evento = () =>
      Effect.gen(function* () {
        passos.push("evento");
        if (acao.falha === "evento") yield* Effect.fail("falha-evento");
      });
    const saida = await Effect.runPromiseExit(
      executarPublicacao(
        acao.publicada,
        instancia.defeito ? Effect.void : persistir,
        evento,
      ),
    );
    const resultado = { acao, passos, resultado: saida._tag };
    instancia.resultados.push(resultado);
    return resultado;
  },
  observe: (instancia) => instancia,
});

export default test<Acao, object, { publicacao: typeof publicacao }>({
  id: "publicacao-ordem-falhas",
  bug: "persistencia-omitida",
  maxSteps: 10,
  concurrency: 2,
  hosts: { publicacao },
  state: () => ({}),
  choices: () => [
    choice({ publicada: false, falha: "nenhuma" }),
    choice({ publicada: true, falha: "nenhuma" }),
    choice({ publicada: false, falha: "persistir" }),
    choice({ publicada: true, falha: "persistir" }),
    choice({ publicada: false, falha: "evento" }),
    choice({ publicada: true, falha: "evento" }),
  ],
  act: (w, acao) => {
    w.hosts.publicacao.send(acao);
  },
  check: (w) => {
    for (const { acao, passos, resultado } of w.snapshots.publicacao
      .resultados) {
      assert(passos[0] === "persistir", "persistencia-primeiro");
      assert(
        passos.length === (acao.falha === "persistir" ? 1 : 2),
        "numero-de-etapas",
      );
      assert(
        acao.falha === "persistir" || passos[1] === "evento",
        "evento-apos-persistencia",
      );
      assert(
        resultado === (acao.falha === "nenhuma" ? "Success" : "Failure"),
        "falha-propagada",
      );
    }
  },
});
