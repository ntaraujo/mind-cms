import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  minimoPessoasNoDashboardDaEmpresa,
  usuarioIdSchema,
  type Dashboard,
  type FiltroDashboard,
} from "@mind/contrato";

import { empresasIniciais } from "./empresas";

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

interface InscricaoMock {
  readonly empresaId: string;
  readonly eventoId: string;
  readonly jornadaId: string;
  readonly alunoId: string;
  readonly data: string;
}

interface PresencaMock {
  readonly empresaId: string;
  readonly eventoId: string;
  readonly jornadaId: string;
  readonly alunoId: string;
  readonly data: string;
}

interface DadosMock {
  readonly matriculas: ReadonlyArray<MatriculaMock>;
  readonly inicios: ReadonlyArray<InicioMock>;
  readonly conclusoesAula: ReadonlyArray<ConclusaoAulaMock>;
  readonly conclusoesCurso: ReadonlyArray<ConclusaoCursoMock>;
  readonly inscricoes: ReadonlyArray<InscricaoMock>;
  readonly presencas: ReadonlyArray<PresencaMock>;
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

const data = (dias: number, horas: number) =>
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

const criarDados = (): DadosMock => {
  const matriculas: Array<MatriculaMock> = [];
  const inicios: Array<InicioMock> = [];
  const conclusoesAula: Array<ConclusaoAulaMock> = [];
  const conclusoesCurso: Array<ConclusaoCursoMock> = [];
  const inscricoes: Array<InscricaoMock> = [];
  const presencas: Array<PresencaMock> = [];

  const empresas = [
    { id: empresaA, alunos: 18, deslocamento: 0 },
    { id: empresaB, alunos: 12, deslocamento: 4 },
  ];

  for (const empresa of empresas) {
    for (let aluno = 0; aluno < empresa.alunos; aluno += 1) {
      const alunoId = usuarioIdSchema.parse(
        `${empresa.id}-aluno-${String(aluno + 1).padStart(2, "0")}`,
      );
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

        const matriculaData = data(deslocamentoDia, indiceCurso);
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
          const inicioData = data(diaAula, 10 + (aluno % 5));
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
          conclusoesAula.push({
            empresaId: empresa.id,
            alunoId,
            cursoId: curso.id,
            jornadaId: curso.jornada,
            aulaId,
            ordemAula: ordem,
            data: data(diaAula, 12 + (aluno % 4)),
          });
        }

        if (aulaAbandono === null) {
          conclusoesCurso.push({
            empresaId: empresa.id,
            alunoId,
            cursoId: curso.id,
            jornadaId: curso.jornada,
            data: data(deslocamentoDia + 1 + curso.aulas * 2, 16),
          });
        }
      }

      const livePassada = eventoAoVivoIdSchema.parse("live-passada-2026");
      const liveFutura = eventoAoVivoIdSchema.parse("live-futura-2026");
      const sessaoPresencial = eventoAoVivoIdSchema.parse(
        "sessao-presencial-2026",
      );

      if (aluno < Math.min(12, empresa.alunos)) {
        inscricoes.push({
          empresaId: empresa.id,
          eventoId: livePassada,
          jornadaId: "jornada-flow",
          alunoId,
          data: data(42 + (aluno % 3), 9),
        });
        if (aluno < (empresa.id === empresaA ? 9 : 5)) {
          presencas.push({
            empresaId: empresa.id,
            eventoId: livePassada,
            jornadaId: "jornada-flow",
            alunoId,
            data: data(49, 14 + (aluno % 2)),
          });
        }
      }
      if (aluno >= 4 && aluno < Math.min(15, empresa.alunos)) {
        inscricoes.push({
          empresaId: empresa.id,
          eventoId: liveFutura,
          jornadaId: "jornada-focus",
          alunoId,
          data: data(62 + (aluno % 4), 11),
        });
      }
      if (aluno >= 2 && aluno < Math.min(16, empresa.alunos)) {
        inscricoes.push({
          empresaId: empresa.id,
          eventoId: sessaoPresencial,
          jornadaId: "jornada-mastery",
          alunoId,
          data: data(55 + (aluno % 3), 15),
        });
        if (aluno >= 2 && aluno < Math.min(11, empresa.alunos)) {
          presencas.push({
            empresaId: empresa.id,
            eventoId: sessaoPresencial,
            jornadaId: "jornada-mastery",
            alunoId,
            data: data(67, 13 + (aluno % 3)),
          });
        }
      }
    }
  }

  return {
    matriculas,
    inicios,
    conclusoesAula,
    conclusoesCurso,
    inscricoes,
    presencas,
  };
};

const dadosMock = criarDados();

const noFiltro = (
  registro: {
    readonly empresaId: string;
    readonly jornadaId: string;
    readonly data: string;
  },
  empresaId: string,
  filtro: FiltroDashboard,
) =>
  registro.empresaId === empresaId &&
  (filtro.jornadaId === null || registro.jornadaId === filtro.jornadaId) &&
  Date.parse(registro.data) >= Date.parse(filtro.inicio) &&
  Date.parse(registro.data) <= Date.parse(filtro.fim);

export const calcularDashboardMock = (
  empresaId: string,
  filtro: FiltroDashboard,
  plataforma: boolean,
): Dashboard => {
  const podeExibir = (tamanho: number) =>
    plataforma || tamanho >= minimoPessoasNoDashboardDaEmpresa;
  const matriculas = dadosMock.matriculas.filter((registro) =>
    noFiltro(registro, empresaId, filtro),
  );
  const conclusoesCurso = dadosMock.conclusoesCurso.filter((registro) =>
    noFiltro(registro, empresaId, filtro),
  );

  const alunosMatriculados = new Set(
    matriculas.map((matricula) => matricula.alunoId),
  );
  const alunosConcluintes = new Set(
    conclusoesCurso
      .map((conclusao) => conclusao.alunoId)
      .filter((alunoId) => alunosMatriculados.has(alunoId)),
  );
  const taxaConclusao =
    alunosMatriculados.size === 0 || !podeExibir(alunosMatriculados.size)
      ? null
      : alunosConcluintes.size / alunosMatriculados.size;

  const iniciosDoPeriodo = dadosMock.inicios.filter((registro) =>
    noFiltro(registro, empresaId, filtro),
  );
  const conclusoesAula = dadosMock.conclusoesAula.filter(
    (registro) => registro.empresaId === empresaId,
  );
  const iniciosDaEmpresa = dadosMock.inicios.filter(
    (registro) => registro.empresaId === empresaId,
  );

  const iniciaramPorAula = new Map<
    string,
    { cursoId: string; aulaId: string; alunos: Set<string> }
  >();
  for (const inicio of iniciosDoPeriodo) {
    const chave = `${inicio.cursoId}|${inicio.aulaId}`;
    const atual = iniciaramPorAula.get(chave);
    if (atual === undefined) {
      iniciaramPorAula.set(chave, {
        cursoId: inicio.cursoId,
        aulaId: inicio.aulaId,
        alunos: new Set([inicio.alunoId]),
      });
    } else {
      atual.alunos.add(inicio.alunoId);
    }
  }

  const chavesConcluidas = new Set(
    conclusoesAula.map(
      (conclusao) =>
        `${conclusao.alunoId}|${conclusao.cursoId}|${conclusao.aulaId}`,
    ),
  );
  const ordemMaximaPorAlunoCurso = new Map<string, number>();
  for (const inicio of iniciosDaEmpresa) {
    const chave = `${inicio.alunoId}|${inicio.cursoId}`;
    const atual = ordemMaximaPorAlunoCurso.get(chave);
    if (atual === undefined || inicio.ordemAula > atual) {
      ordemMaximaPorAlunoCurso.set(chave, inicio.ordemAula);
    }
  }

  const aulasMaisAbandono = [...iniciaramPorAula.values()]
    .filter((grupo) => podeExibir(grupo.alunos.size))
    .map((grupo) => {
      let abandonaram = 0;
      for (const alunoId of grupo.alunos) {
        const inicio = iniciosDoPeriodo.find(
          (registro) =>
            registro.alunoId === alunoId &&
            registro.cursoId === grupo.cursoId &&
            registro.aulaId === grupo.aulaId,
        );
        if (inicio === undefined) {
          throw new Error("Início fictício não encontrado");
        }
        const concluiu = chavesConcluidas.has(
          `${alunoId}|${grupo.cursoId}|${grupo.aulaId}`,
        );
        const ordemMaxima = ordemMaximaPorAlunoCurso.get(
          `${alunoId}|${grupo.cursoId}`,
        );
        if (ordemMaxima === undefined) {
          throw new Error("Ordem fictícia não encontrada");
        }
        const iniciouPosterior = ordemMaxima > inicio.ordemAula;
        if (!concluiu && !iniciouPosterior) {
          abandonaram += 1;
        }
      }
      const iniciaram = grupo.alunos.size;
      return {
        aulaId: aulaIdSchema.parse(grupo.aulaId),
        cursoId: cursoIdSchema.parse(grupo.cursoId),
        iniciaram,
        abandonaram,
        taxaAbandono: abandonaram / iniciaram,
      };
    })
    .sort((a, b) => {
      if (b.taxaAbandono !== a.taxaAbandono) {
        return b.taxaAbandono - a.taxaAbandono;
      }
      if (b.iniciaram !== a.iniciaram) {
        return b.iniciaram - a.iniciaram;
      }
      return (
        a.aulaId.localeCompare(b.aulaId) || a.cursoId.localeCompare(b.cursoId)
      );
    });

  const inscritosPorEvento = new Map<string, Set<string>>();
  for (const inscricao of dadosMock.inscricoes.filter((registro) =>
    noFiltro(registro, empresaId, filtro),
  )) {
    const atual = inscritosPorEvento.get(inscricao.eventoId);
    if (atual === undefined) {
      inscritosPorEvento.set(inscricao.eventoId, new Set([inscricao.alunoId]));
    } else {
      atual.add(inscricao.alunoId);
    }
  }
  const presentesPorEvento = new Map<string, Set<string>>();
  for (const presenca of dadosMock.presencas.filter((registro) =>
    noFiltro(registro, empresaId, filtro),
  )) {
    const atual = presentesPorEvento.get(presenca.eventoId);
    if (atual === undefined) {
      presentesPorEvento.set(presenca.eventoId, new Set([presenca.alunoId]));
    } else {
      atual.add(presenca.alunoId);
    }
  }
  const idsEventos = new Set([
    ...inscritosPorEvento.keys(),
    ...presentesPorEvento.keys(),
  ]);

  const tamanhoDoConjunto = (
    mapa: Map<string, Set<string>>,
    eventoId: string,
  ) => {
    const conjunto = mapa.get(eventoId);
    return conjunto === undefined ? 0 : conjunto.size;
  };
  const eventos = [...idsEventos]
    .filter((eventoId) => {
      const inscritos = inscritosPorEvento.get(eventoId);
      const presentes = presentesPorEvento.get(eventoId);
      const pessoas = new Set<string>();
      inscritos?.forEach((alunoId) => pessoas.add(alunoId));
      presentes?.forEach((alunoId) => pessoas.add(alunoId));
      return podeExibir(pessoas.size);
    })
    .sort((a, b) => a.localeCompare(b))
    .map((eventoId) => ({
      eventoId: eventoAoVivoIdSchema.parse(eventoId),
      inscritos: tamanhoDoConjunto(inscritosPorEvento, eventoId),
      presentes: tamanhoDoConjunto(presentesPorEvento, eventoId),
    }));

  return {
    matriculas: podeExibir(alunosMatriculados.size) ? matriculas.length : null,
    taxaConclusao,
    aulasMaisAbandono,
    eventos,
  };
};
