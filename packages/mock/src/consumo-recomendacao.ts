import type {
  EmpresaId,
  EventoDominio,
  EventoDominioId,
  RecomendacaoCalculada,
  UsuarioId,
} from "@mind/contrato";

import type { criarProdutorPrioridadeMock } from "./prioridade-recomendacao";

type FatoIndividual = Extract<
  EventoDominio,
  {
    tipo:
      | "matricula.criada"
      | "aula.concluida"
      | "curso.concluido"
      | "trilha.concluida"
      | "sinal.recebido";
  }
>;

export const criarConsumoRecomendacaoMock = (
  produzir: ReturnType<typeof criarProdutorPrioridadeMock>,
  calcular: (
    fato: FatoIndividual,
    sinais: readonly Extract<EventoDominio, { tipo: "sinal.recebido" }>[],
  ) => RecomendacaoCalculada | null,
) => {
  const alunos = new Map<
    EmpresaId,
    Map<
      UsuarioId,
      {
        readonly recebidos: Set<EventoDominioId>;
        readonly sinais: Extract<EventoDominio, { tipo: "sinal.recebido" }>[];
      }
    >
  >();

  const consumir = (fato: FatoIndividual) => {
    let empresa = alunos.get(fato.empresa);
    if (empresa === undefined) {
      empresa = new Map();
      alunos.set(fato.empresa, empresa);
    }
    let aluno = empresa.get(fato.payload.usuarioId);
    if (aluno === undefined) {
      aluno = { recebidos: new Set(), sinais: [] };
      empresa.set(fato.payload.usuarioId, aluno);
    }
    if (aluno.recebidos.has(fato.id)) return { estado: "reentregue" } as const;
    const sinais =
      fato.tipo === "sinal.recebido" ? [...aluno.sinais, fato] : aluno.sinais;
    const decisao = calcular(fato, sinais);
    if (fato.tipo === "sinal.recebido") aluno.sinais.push(fato);
    aluno.recebidos.add(fato.id);
    return produzir(fato.empresa, fato.payload.usuarioId, decisao, new Date());
  };

  const lerSinais = (empresaId: EmpresaId, usuarioId: UsuarioId) => {
    const empresa = alunos.get(empresaId);
    if (empresa === undefined) return [];
    const aluno = empresa.get(usuarioId);
    if (aluno === undefined) return [];
    return aluno.sinais;
  };

  const excluir = (empresaId: EmpresaId, usuarioId: UsuarioId) => {
    const empresa = alunos.get(empresaId);
    if (empresa !== undefined) empresa.delete(usuarioId);
  };

  return { consumir, lerSinais, excluir };
};
