import { assert, choice, host, test } from "@anomaly/tear/mbt";
import {
  certificadoSchema,
  progressoCursoSchema,
} from "../../mind-cms/packages/contrato/src/progresso";
import { duracaoDoVideo } from "../../mind-cms/packages/mock/src/estado";
import { catalogo, criarEstado, empresaId, usuarioId } from "./catalogo";

const cursos = [...catalogo.cursos.values()].filter(
  (c) => c.base.jornadaId === "jornada-flow",
);
const aulas = cursos.flatMap((c) => c.aulas);
const instante = new Date("2026-12-20T12:00:00.000Z");

const progresso = host({
  open: () => criarEstado(),
  act: ({ estado }, acao) => {
    if (acao.tipo === "matricular") {
      estado.matricular(usuarioId, cursos[acao.indice], instante);
      return [];
    }
    const aula = aulas[acao.indice];
    if (aula.publicada.tipo === "texto")
      return estado.concluirTexto(usuarioId, aula, instante);
    if (aula.publicada.tipo === "video") {
      const duracao = duracaoDoVideo(aula);
      return estado.registrarVideo(
        usuarioId,
        aula,
        duracao,
        [{ inicioSegundos: 0, fimSegundos: duracao }],
        instante,
      );
    }
    throw new Error("Tipo de aula fora do cenário");
  },
  observe: ({ estado, saida }) => ({
    cursos: cursos.map((c) => estado.progressoCurso(usuarioId, c)),
    certificados: estado.aluno(usuarioId).certificados,
    eventos: saida.eventos.filter((e) =>
      [
        "matricula.criada",
        "aula.iniciada",
        "aula.concluida",
        "curso.concluido",
        "trilha.concluida",
        "certificado.emitido",
      ].includes(e.tipo),
    ),
    falhas: saida.falhas.length,
  }),
});

export default test({
  id: "curso-jornada-mock",
  maxSteps: 50,
  cover: { "jornada-concluida": 0, "curso-concluido": 0 },
  hosts: { progresso },
  choices: (w) => [
    ...aulas.map((a, indice) =>
      choice(
        { tipo: "aula", indice },
        w.snapshots.progresso.cursos
          .find((c) => c.cursoId === a.cursoId)
          .aulas.find((x) => x.aulaId === a.resumo.id).situacao === "concluida"
          ? 1
          : 8,
      ),
    ),
    ...cursos.map((_, indice) => choice({ tipo: "matricular", indice })),
  ],
  act: (w, acao) => w.hosts.progresso.send(acao),
  check: (w) => {
    const {
      cursos: progressoCursos,
      certificados,
      eventos,
      falhas,
    } = w.snapshots.progresso;
    assert(falhas === 0, "eventos-entregues");
    assert(
      progressoCursos.every((c) => progressoCursoSchema.safeParse(c).success),
      "contrato-curso",
    );
    assert(
      certificados.every((c) => certificadoSchema.safeParse(c).success),
      "contrato-certificados",
    );
    for (const curso of progressoCursos) {
      const concluiu = curso.aulasConcluidas === curso.totalAulas;
      assert(
        certificados.filter(
          (c) => c.tipo === "curso" && c.cursoId === curso.cursoId,
        ).length === Number(concluiu),
        "certificado-curso-unico",
      );
      assert(
        eventos.filter(
          (e) =>
            e.tipo === "curso.concluido" && e.payload.cursoId === curso.cursoId,
        ).length === Number(concluiu),
        "evento-curso-unico",
      );
      assert(
        eventos.filter(
          (e) =>
            e.tipo === "matricula.criada" &&
            e.payload.cursoId === curso.cursoId,
        ).length <= 1,
        "matricula-unica",
      );
    }
    const todos = progressoCursos.every(
      (c) => c.aulasConcluidas === c.totalAulas,
    );
    if (todos) w.collect("jornada-concluida");
    if (progressoCursos.some((c) => c.aulasConcluidas === c.totalAulas))
      w.collect("curso-concluido");
    assert(
      certificados.filter(
        (c) => c.tipo === "jornada" && c.jornadaId === "jornada-flow",
      ).length === Number(todos),
      "certificado-jornada-unico",
    );
    assert(
      eventos.filter(
        (e) =>
          e.tipo === "trilha.concluida" &&
          e.payload.jornadaId === "jornada-flow",
      ).length === Number(todos),
      "evento-jornada-unico",
    );
    assert(
      eventos.filter((e) => e.tipo === "certificado.emitido").length ===
        certificados.length,
      "um-evento-por-certificado",
    );
  },
});
