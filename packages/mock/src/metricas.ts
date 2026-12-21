import {
  aulaIdSchema,
  cursoIdSchema,
  eventoAoVivoIdSchema,
  minimoPessoasNoDashboardDaEmpresa,
  montarSerie,
  type Dashboard,
  type FiltroDashboard,
  type AgendaDemonstracao,
  type ParticipantesDemonstracao,
  type FatosProgressoDemonstracao,
  type AulaPersistida,
  type CursoId,
  type UsuarioId,
  type EmpresaId,
} from "@mind/contrato";

import type { Catalogo } from "./dados/catalogo";
import {
  criarDadosCursos,
  type criarGruposMembrosDashboard,
} from "./dados/membros-dashboard";

export const criarDadosMetricasMock = (
  gruposMembrosDashboard: ReturnType<typeof criarGruposMembrosDashboard>,
  catalogo: Catalogo,
  referencia: Date,
  turma: ParticipantesDemonstracao,
  agenda: AgendaDemonstracao,
  projetar: (
    grupos: typeof gruposMembrosDashboard,
    aulas: readonly {
      cursoId: CursoId;
      aulaId: AulaPersistida["id"];
      tipo: AulaPersistida["tipo"];
    }[],
    referencia: Date,
    turma: ParticipantesDemonstracao,
    presencas: readonly {
      empresaId: EmpresaId;
      usuarioId: UsuarioId;
      aulaId: AulaPersistida["id"];
      registradaEm: string;
    }[],
    marcos: {
      aulaId: AulaPersistida["id"];
      publicadaEm: string;
    }[],
  ) => FatosProgressoDemonstracao,
  progressoIndividual: FatosProgressoDemonstracao,
  marcos: Parameters<typeof projetar>[5],
) => {
  const aulas = [...catalogo.cursos.values()].flatMap((curso) =>
    curso.aulas.map(({ cursoId, publicada }) => ({
      cursoId,
      aulaId: publicada.id,
      tipo: publicada.tipo,
    })),
  );
  // Cada inscrição e cada presença se junta ao evento e à sessão da agenda
  // que ela cita; percorre-se o que existe em vez de procurar e lançar.
  const inscricoes = agenda.inscricoes.flatMap(
    ({ empresaId, eventoId, usuarioId, confirmadoEm }) =>
      agenda.eventos
        .filter((evento) => evento.id === eventoId)
        .map((evento) => ({
          empresaId,
          eventoId,
          jornadaId: evento.jornadaId,
          alunoId: usuarioId,
          data: confirmadoEm,
        })),
  );
  const presencas = agenda.presencas.flatMap(
    ({ empresaId, usuarioId, presenca }) =>
      agenda.sessoes
        .filter((sessao) => sessao.id === presenca.sessaoId)
        .map((sessao) => ({
          empresaId,
          usuarioId,
          aulaId: sessao.aulaId,
          registradaEm: presenca.registradaEm,
          eventoId: sessao.eventoId,
          jornadaId: sessao.jornadaId,
        })),
  );
  return {
    ...criarDadosCursos([
      ...projetar(
        gruposMembrosDashboard,
        aulas,
        referencia,
        turma,
        presencas,
        marcos,
      ),
      ...progressoIndividual,
    ]),
    inscricoes,
    presencas: presencas.map(
      ({ empresaId, usuarioId, registradaEm, eventoId, jornadaId }) => ({
        empresaId,
        eventoId,
        jornadaId,
        alunoId: usuarioId,
        data: registradaEm,
      }),
    ),
  };
};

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
  dadosMock: ReturnType<typeof criarDadosMetricasMock>,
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

  // Por aula, cada aluno que a iniciou no período, com a ordem do primeiro
  // início dele nessa aula.
  const iniciaramPorAula = new Map<
    string,
    { cursoId: string; aulaId: string; alunos: Map<string, number> }
  >();
  for (const inicio of iniciosDoPeriodo) {
    const chave = `${inicio.cursoId}|${inicio.aulaId}`;
    const atual = iniciaramPorAula.get(chave);
    if (atual === undefined) {
      iniciaramPorAula.set(chave, {
        cursoId: inicio.cursoId,
        aulaId: inicio.aulaId,
        alunos: new Map([[inicio.alunoId, inicio.ordemAula]]),
      });
    } else if (!atual.alunos.has(inicio.alunoId)) {
      atual.alunos.set(inicio.alunoId, inicio.ordemAula);
    }
  }

  const chavesConcluidas = new Set(
    conclusoesAula.map(
      (conclusao) =>
        `${conclusao.alunoId}|${conclusao.cursoId}|${conclusao.aulaId}`,
    ),
  );
  // Um início foi seguido de outro posterior no mesmo curso quando a ordem
  // dele fica abaixo da maior ordem que o aluno iniciou nesse curso.
  const ordensPorAlunoCurso = new Map<string, number[]>();
  for (const inicio of iniciosDaEmpresa) {
    const chave = `${inicio.alunoId}|${inicio.cursoId}`;
    const ordens = ordensPorAlunoCurso.get(chave);
    if (ordens === undefined) {
      ordensPorAlunoCurso.set(chave, [inicio.ordemAula]);
    } else {
      ordens.push(inicio.ordemAula);
    }
  }
  const seguidosDePosterior = new Set<string>();
  for (const [chave, ordens] of ordensPorAlunoCurso) {
    const maxima = Math.max(...ordens);
    for (const ordem of ordens) {
      if (ordem < maxima) seguidosDePosterior.add(`${chave}|${ordem}`);
    }
  }

  const aulasMaisAbandono = [...iniciaramPorAula.values()]
    .filter((grupo) => podeExibir(grupo.alunos.size))
    .map((grupo) => {
      let abandonaram = 0;
      for (const [alunoId, ordemAula] of grupo.alunos) {
        const concluiu = chavesConcluidas.has(
          `${alunoId}|${grupo.cursoId}|${grupo.aulaId}`,
        );
        const iniciouPosterior = seguidosDePosterior.has(
          `${alunoId}|${grupo.cursoId}|${ordemAula}`,
        );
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
