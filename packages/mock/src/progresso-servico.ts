import {
  progressoServicoContrato,
  type ContextoInicialServico,
  type ContextoServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { EstadoProgresso } from "./estado";

export const criarRotasProgressoPorFatoMock = (
  comServico: Definidores["comServico"],
  estado: EstadoProgresso,
  autenticar: (capacidade: object) => ContextoServico | null,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
) => ({
  matriculasRecomendacao: comServico(
    progressoServicoContrato.matriculasRecomendacao,
  ).handler(async ({ context, errors, signal }) => {
    if (
      context.servico !== "recomendacao" ||
      (context.fato.tipo !== "matricula.criada" &&
        context.fato.tipo !== "aula.concluida" &&
        context.fato.tipo !== "curso.concluido" &&
        context.fato.tipo !== "trilha.concluida" &&
        context.fato.tipo !== "sinal.recebido")
    )
      throw errors.SEM_PERMISSAO();
    const capacidade = context.capacidadeServico;
    if (capacidade === null) throw errors.SEM_PERMISSAO();
    const vinculo = await criarClienteVinculo({
      capacidadeServico: capacidade,
    })(undefined, signal === undefined ? {} : { signal });
    const atual = autenticar(capacidade);
    if (
      atual === null ||
      atual.servico !== context.servico ||
      atual.fato !== context.fato ||
      vinculo.situacao !== "ativo" ||
      vinculo.empresaId !== context.fato.empresa ||
      vinculo.usuarioId !== context.fato.payload.usuarioId
    )
      throw errors.SEM_PERMISSAO();
    return [
      ...estado.aluno(vinculo.empresaId, vinculo.usuarioId).matriculas,
    ].map(([cursoId, matricula]) => ({
      cursoId,
      concluidaEm:
        matricula.concluidaEm === null
          ? null
          : matricula.concluidaEm.toISOString(),
    }));
  }),
});
