import type {
  EmpresaId,
  RecomendacaoCalculada,
  UsuarioId,
} from "@mind/contrato";

import type { SaidaEventos } from "./saida";

export const criarProdutorPrioridadeMock = (saida: SaidaEventos) => {
  const decisoes = new Map<
    EmpresaId,
    Map<
      UsuarioId,
      {
        readonly decisao: RecomendacaoCalculada | null;
        readonly calculadaEm: string;
      }
    >
  >();

  return (
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    decisao: RecomendacaoCalculada | null,
    calculadaEm: Date,
  ) => {
    let alunos = decisoes.get(empresaId);
    if (alunos === undefined) {
      alunos = new Map();
      decisoes.set(empresaId, alunos);
    }
    const anterior = alunos.get(usuarioId);
    const instante = calculadaEm.toISOString();
    if (
      anterior !== undefined &&
      Date.parse(anterior.calculadaEm) > calculadaEm.getTime()
    )
      return { estado: "desatualizada" } as const;
    alunos.set(usuarioId, { decisao, calculadaEm: instante });
    if (
      decisao === null ||
      (anterior !== undefined &&
        anterior.decisao !== null &&
        anterior.decisao.cursoId === decisao.cursoId &&
        anterior.decisao.jornadaId === decisao.jornadaId &&
        anterior.decisao.origem.textoVisivel === decisao.origem.textoVisivel)
    )
      return { estado: "sem_evento" } as const;
    return saida.registrar(empresaId, calculadaEm, {
      tipo: "prioridade.definida",
      payload: {
        usuarioId,
        cursoId: decisao.cursoId,
        jornadaId: decisao.jornadaId,
        textoVisivel: decisao.origem.textoVisivel,
      },
    });
  };
};
