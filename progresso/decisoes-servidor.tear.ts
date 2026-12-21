import { createRequire } from "node:module";
import { assert, choice, host, test } from "@anomaly/tear/mbt";
import {
  decidirConclusaoAula,
  decidirConclusaoCurso,
  decidirConclusaoJornada,
} from "../../mind-cms/packages/servidor/modulos/progresso/avanco";
import {
  aulaIdSchema,
  cursoIdSchema,
} from "../../mind-cms/packages/contrato/src/ids";

const { Effect } = createRequire(
  new URL("../../mind-cms/packages/servidor/package.json", import.meta.url),
)("effect");
const cursos = ["curso-um", "curso-dois"].map((id) => cursoIdSchema.parse(id));
const aulas = ["aula-um", "aula-dois", "aula-tres", "aula-quatro"].map((id) =>
  aulaIdSchema.parse(id),
);
const progresso = host({
  open: (ctx) => ({
    bug: ctx.bug === "omitir-conclusao-curso",
    situacoes: Array(4).fill("nao_iniciada"),
    cursos: Array(2).fill("ativa"),
    jornada: false,
    conclusoesAula: Array(4).fill(0),
    conclusoesCurso: Array(2).fill(0),
    conclusoesJornada: 0,
  }),
  act: async (app, acao) => {
    const i = acao.indice;
    const aula = await Effect.runPromise(
      decidirConclusaoAula(app.situacoes[i]),
    );
    app.situacoes[i] = aula.situacao;
    app.conclusoesAula[i] += Number(aula.concluiu);
    const curso = Math.floor(i / 2);
    const resultado = await Effect.runPromise(
      decidirConclusaoCurso(
        app.cursos[curso],
        aulas.slice(curso * 2, curso * 2 + 2),
        aulas.filter((_, n) => app.situacoes[n] === "concluida"),
      ),
    );
    app.cursos[curso] = app.bug ? "ativa" : resultado.situacao;
    app.conclusoesCurso[curso] += Number(resultado.concluiu);
    const concluiuJornada = decidirConclusaoJornada(
      cursos,
      cursos.filter((_, n) => app.cursos[n] === "concluida"),
      app.jornada,
    );
    app.jornada ||= concluiuJornada;
    app.conclusoesJornada += Number(concluiuJornada);
    return null;
  },
  observe: (app) => app,
});

export default test({
  id: "decisoes-servidor",
  bug: "omitir-conclusao-curso",
  maxSteps: 16,
  cover: { jornada: 0, repeticao: 0 },
  hosts: { progresso },
  choices: () => aulas.map((_, indice) => choice({ indice })),
  act: (w, acao) => w.hosts.progresso.send(acao),
  check: (w) => {
    const app = w.snapshots.progresso;
    for (let i = 0; i < 4; i++)
      assert(
        app.conclusoesAula[i] === Number(app.situacoes[i] === "concluida"),
        "aula-uma-conclusao",
      );
    for (let i = 0; i < 2; i++) {
      const concluidas = app.situacoes
        .slice(i * 2, i * 2 + 2)
        .every((s) => s === "concluida");
      assert(
        (app.cursos[i] === "concluida") === concluidas,
        "curso-depende-das-aulas",
      );
      assert(
        app.conclusoesCurso[i] === Number(concluidas),
        "curso-uma-conclusao",
      );
    }
    const todos = app.cursos.every((c) => c === "concluida");
    assert(
      app.jornada === todos && app.conclusoesJornada === Number(todos),
      "jornada-uma-conclusao",
    );
    if (todos) w.collect("jornada");
    if (w.step > app.conclusoesAula.reduce((a, b) => a + b, 0))
      w.collect("repeticao");
  },
});
