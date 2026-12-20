import { aulaIdSchema, empresaIdSchema, usuarioIdSchema } from "@mind/contrato";

import { empresasIniciais } from "../empresas";

interface CursoMock {
  readonly id: string;
  readonly jornada: string;
  readonly aulas: number;
  readonly abandonoConcentrado: number | null;
}

interface MatriculaMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly data: string;
}

interface InicioMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly aulaId: string;
  readonly ordemAula: number;
  readonly data: string;
}

interface ConclusaoAulaMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly aulaId: string;
  readonly ordemAula: number;
  readonly data: string;
}

interface ConclusaoCursoMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly data: string;
}

const cursos: ReadonlyArray<CursoMock> = [
  {
    id: "curso-decisao-sob-pressao",
    jornada: "jornada-flow",
    aulas: 8,
    abandonoConcentrado: 3,
  },
  {
    id: "curso-foco-e-atencao-no-trabalho-hibrido",
    jornada: "jornada-flow",
    aulas: 8,
    abandonoConcentrado: null,
  },
  {
    id: "curso-conversas-dificeis",
    jornada: "jornada-flow",
    aulas: 8,
    abandonoConcentrado: 5,
  },
  {
    id: "curso-significado-no-trabalho",
    jornada: "jornada-focus",
    aulas: 8,
    abandonoConcentrado: null,
  },
  {
    id: "curso-produtividade-sustentavel-e-burnout",
    jornada: "jornada-focus",
    aulas: 8,
    abandonoConcentrado: 2,
  },
  {
    id: "curso-riscos-psicossociais-no-trabalho",
    jornada: "jornada-focus",
    aulas: 8,
    abandonoConcentrado: null,
  },
  {
    id: "curso-seguranca-psicologica-na-pratica",
    jornada: "jornada-mastery",
    aulas: 8,
    abandonoConcentrado: null,
  },
  {
    id: "curso-feedback-erro-e-aprendizagem",
    jornada: "jornada-mastery",
    aulas: 8,
    abandonoConcentrado: 4,
  },
  {
    id: "curso-accountability-sem-medo",
    jornada: "jornada-mastery",
    aulas: 8,
    abandonoConcentrado: 6,
  },
];

/**
 * As mesmas empresas e o mesmo pacote do mock de Empresas, e os mesmos ids
 * de curso, jornada e aula do catálogo: o dashboard conta o que o aluno vê.
 */
const empresaA = empresaIdSchema.parse("empresa-lumen");
const empresaB = empresaIdSchema.parse("empresa-ponte");

const cursosDoPacote = (empresaId: string): ReadonlyArray<CursoMock> => {
  const empresa = empresasIniciais.find((item) => item.id === empresaId);
  if (empresa === undefined) {
    throw new Error(`Empresa ${empresaId} não existe no mock de Empresas`);
  }
  const { jornadas, cursos: avulsos } = empresa.pacote;
  return cursos.filter(
    (curso) =>
      jornadas.some((jornada) => jornada === curso.jornada) ||
      avulsos.some((avulso) => avulso === curso.id),
  );
};

const base = Date.UTC(2026, 9, 1, 9, 0, 0);

export const dataDashboard = (dias: number, horas: number) =>
  new Date(base + dias * 86_400_000 + horas * 3_600_000).toISOString();

const cursoPorIndice = (
  doPacote: ReadonlyArray<CursoMock>,
  indice: number,
): CursoMock => {
  const curso = doPacote[indice];
  if (curso === undefined) {
    throw new Error(`Curso fictício ${indice} não existe`);
  }
  return curso;
};

/** As mesmas identidades são usadas por métricas, eventos e contas do mock. */
export const gruposMembrosDashboard = [
  { id: empresaA, alunos: 18, deslocamento: 0 },
  { id: empresaB, alunos: 12, deslocamento: 4 },
].map((grupo) => ({
  ...grupo,
  membros: Array.from({ length: grupo.alunos }, (_, indice) => {
    const numero = String(indice + 1).padStart(2, "0");
    const empresa = grupo.id === empresaA ? "Lumen" : "Ponte";
    return {
      id: usuarioIdSchema.parse(`${grupo.id}-aluno-${numero}`),
      indice,
      nome: `Aluno ${empresa} ${numero}`,
      email: `aluno-${numero}@${empresa.toLowerCase()}.example`,
    };
  }),
}));

/** Fatos de cursos da demonstração: o dashboard e o histórico leem a mesma origem. */
const criarDadosCursos = () => {
  const matriculas: Array<MatriculaMock> = [];
  const inicios: Array<InicioMock> = [];
  const conclusoesAula: Array<ConclusaoAulaMock> = [];
  const conclusoesCurso: Array<ConclusaoCursoMock> = [];

  for (const empresa of gruposMembrosDashboard) {
    for (const { id: alunoId, indice: aluno } of empresa.membros) {
      const alunoGlobal = aluno + empresa.deslocamento;
      const doPacote = cursosDoPacote(empresa.id);
      const cursosDoAluno: Array<CursoMock> = [];
      const vistos = new Set<string>();
      const candidatos = [
        (aluno * 2 + empresa.deslocamento) % doPacote.length,
        (aluno * 5 + 1 + empresa.deslocamento) % doPacote.length,
        (aluno * 7 + 2 + empresa.deslocamento) % doPacote.length,
      ];
      for (const indice of candidatos) {
        const candidato = cursoPorIndice(doPacote, indice);
        if (!vistos.has(candidato.id)) {
          vistos.add(candidato.id);
          cursosDoAluno.push(candidato);
        }
      }
      for (let indice = 0; vistos.size < 3; indice += 1) {
        const candidato = cursoPorIndice(doPacote, indice % doPacote.length);
        if (!vistos.has(candidato.id)) {
          vistos.add(candidato.id);
          cursosDoAluno.push(candidato);
        }
      }

      const datasPorCurso = new Set<number>();
      for (const [indiceCurso, curso] of cursosDoAluno.entries()) {
        let deslocamentoDia =
          (alunoGlobal * 3 + indiceCurso * 5 + empresa.deslocamento * 7) % 62;
        if (alunoGlobal % 7 === 0) {
          deslocamentoDia -= 18;
        }
        while (datasPorCurso.has(deslocamentoDia)) {
          deslocamentoDia += 1;
        }
        datasPorCurso.add(deslocamentoDia);

        const matriculaData = dataDashboard(deslocamentoDia, indiceCurso);
        matriculas.push({
          empresaId: empresa.id,
          alunoId,
          cursoId: curso.id,
          jornadaId: curso.jornada,
          data: matriculaData,
        });

        const abandonaConcentrado =
          curso.abandonoConcentrado !== null &&
          (alunoGlobal + indiceCurso) % 2 === 0;
        const abandonosEspalhados =
          curso.abandonoConcentrado === null &&
          (alunoGlobal + indiceCurso) % 9 === 0;
        const aulaAbandono = abandonaConcentrado
          ? curso.abandonoConcentrado
          : abandonosEspalhados
            ? 5
            : null;

        const limite = aulaAbandono === null ? curso.aulas : aulaAbandono + 1;
        for (let ordem = 0; ordem < limite; ordem += 1) {
          const aulaId = aulaIdSchema.parse(
            `${curso.id.replace(/^curso-/, "aula-")}-${String(ordem + 1).padStart(2, "0")}`,
          );
          const diaAula = deslocamentoDia + 1 + ordem * 2;
          const horaInicio = 10 + (aluno % 5);
          const inicioData = dataDashboard(diaAula, horaInicio);
          inicios.push({
            empresaId: empresa.id,
            alunoId,
            cursoId: curso.id,
            jornadaId: curso.jornada,
            aulaId,
            ordemAula: ordem,
            data: inicioData,
          });
          if (aulaAbandono === ordem) {
            continue;
          }
          const dataConclusao = dataDashboard(
            diaAula,
            Math.max(horaInicio + 1, 12 + (aluno % 4)),
          );
          conclusoesAula.push({
            empresaId: empresa.id,
            alunoId,
            cursoId: curso.id,
            jornadaId: curso.jornada,
            aulaId,
            ordemAula: ordem,
            data: dataConclusao,
          });
          if (ordem + 1 === curso.aulas) {
            conclusoesCurso.push({
              empresaId: empresa.id,
              alunoId,
              cursoId: curso.id,
              jornadaId: curso.jornada,
              data: dataConclusao,
            });
          }
        }
      }
    }
  }

  return { matriculas, inicios, conclusoesAula, conclusoesCurso };
};

export const cursosDashboardMock = criarDadosCursos();
