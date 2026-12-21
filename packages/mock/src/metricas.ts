import {
  aulaIdSchema,
  cursoIdSchema,
  eventoAoVivoIdSchema,
  minimoPessoasNoDashboardDaEmpresa,
  montarSerie,
  type Dashboard,
  type FiltroDashboard,
} from "@mind/contrato";

import { eventosDemonstracao } from "./dados/eventos-demonstracao";
import {
  cursosDashboardMock,
  dataDashboard,
  gruposMembrosDashboard,
} from "./dados/membros-dashboard";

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

const criarDados = () => {
  const inscricoes: Array<InscricaoMock> = [];
  const presencas: Array<PresencaMock> = [];

  for (const empresa of gruposMembrosDashboard) {
    for (const { id: alunoId, indice: aluno } of empresa.membros) {
      const agenda =
        empresa.id === "empresa-lumen"
          ? eventosDemonstracao.lumen
          : eventosDemonstracao.ponte;
      const dadosEvento = (evento: (typeof agenda)[keyof typeof agenda]) => ({
        eventoId: evento.id,
        jornadaId: `jornada-${evento.jornada}`,
      });

      if (aluno < Math.min(12, empresa.alunos)) {
        inscricoes.push({
          empresaId: empresa.id,
          ...dadosEvento(agenda.passada),
          alunoId,
          data: dataDashboard(42 + (aluno % 3), 9),
        });
        if (aluno < (empresa.deslocamento === 0 ? 9 : 5)) {
          presencas.push({
            empresaId: empresa.id,
            ...dadosEvento(agenda.passada),
            alunoId,
            data: dataDashboard(49, 14 + (aluno % 2)),
          });
        }
      }
      if (aluno >= 4 && aluno < Math.min(15, empresa.alunos)) {
        inscricoes.push({
          empresaId: empresa.id,
          ...dadosEvento(agenda.online),
          alunoId,
          data: dataDashboard(62 + (aluno % 4), 11),
        });
      }
      if (aluno >= 2 && aluno < Math.min(16, empresa.alunos)) {
        inscricoes.push({
          empresaId: empresa.id,
          ...dadosEvento(agenda.presencial),
          alunoId,
          data: dataDashboard(55 + (aluno % 3), 15),
        });
        if (aluno >= 2 && aluno < Math.min(11, empresa.alunos)) {
          presencas.push({
            empresaId: empresa.id,
            ...dadosEvento(agenda.presencial),
            alunoId,
            data: dataDashboard(67, 13 + (aluno % 3)),
          });
        }
      }
    }
  }

  return {
    ...cursosDashboardMock,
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

/** Toda a história até o fim do período, como as séries do servidor. */
const ateOFim = (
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
    serieMatriculas: montarSerie({
      inicio: filtro.inicio,
      fim: filtro.fim,
      registros: dadosMock.matriculas.filter((registro) =>
        ateOFim(registro, empresaId, filtro),
      ),
      contar: "registros",
      restrito: !plataforma,
    }),
    serieConclusoes: montarSerie({
      inicio: filtro.inicio,
      fim: filtro.fim,
      registros: dadosMock.conclusoesCurso.filter((registro) =>
        ateOFim(registro, empresaId, filtro),
      ),
      contar: "pessoas",
      restrito: !plataforma,
    }),
    aulasMaisAbandono,
    eventos,
  };
};
