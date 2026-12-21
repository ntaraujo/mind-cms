import {
  empresaIdSchema,
  type FatosProgressoDemonstracao,
  type ParticipantesDemonstracao,
} from "@mind/contrato";

export interface MatriculaMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly data: string;
}

export interface InicioMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly aulaId: string;
  readonly ordemAula: number;
  readonly data: string;
}

export interface ConclusaoAulaMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly aulaId: string;
  readonly ordemAula: number;
  readonly data: string;
}

export interface ConclusaoCursoMock {
  readonly empresaId: string;
  readonly alunoId: string;
  readonly cursoId: string;
  readonly jornadaId: string;
  readonly data: string;
}

const empresaA = empresaIdSchema.parse("empresa-lumen");
const empresaB = empresaIdSchema.parse("empresa-ponte");

export const criarGruposMembrosDashboard = (
  participantesDemonstracao: ParticipantesDemonstracao,
) =>
  [
    { id: empresaA, deslocamento: 0 },
    { id: empresaB, deslocamento: 4 },
  ].map((grupo) => {
    const membros = participantesDemonstracao
      .filter(({ empresaId }) => empresaId === grupo.id)
      .map(({ membro }, indice) => ({
        id: membro.usuarioId,
        indice,
        nome: membro.nome,
        email: membro.email,
        cargo: membro.cargo,
      }));
    return { ...grupo, alunos: membros.length, membros };
  });

export const criarDadosCursos = (fatos: FatosProgressoDemonstracao) => {
  const matriculas: Array<MatriculaMock> = [];
  const inicios: Array<InicioMock> = [];
  const conclusoesAula: Array<ConclusaoAulaMock> = [];
  const conclusoesCurso: Array<ConclusaoCursoMock> = [];

  for (const fato of fatos) {
    const comum = {
      empresaId: fato.empresaId,
      alunoId: fato.alunoId,
      cursoId: fato.cursoId,
      jornadaId: fato.jornadaId,
    };
    matriculas.push({ ...comum, data: fato.matriculadoEm });
    if (fato.concluidaEm !== null)
      conclusoesCurso.push({ ...comum, data: fato.concluidaEm });
    for (const aula of fato.aulas) {
      const dados = {
        ...comum,
        aulaId: aula.aulaId,
        ordemAula: aula.ordemAula,
      };
      if (aula.iniciadaEm !== null)
        inicios.push({ ...dados, data: aula.iniciadaEm });
      if (aula.concluidaEm !== null)
        conclusoesAula.push({ ...dados, data: aula.concluidaEm });
    }
  }
  return { matriculas, inicios, conclusoesAula, conclusoesCurso };
};
