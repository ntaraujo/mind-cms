import {
  progressoServicoContrato,
  type ContextoInicialServico,
  type ContextoServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { Effect } from "effect";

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
  ).handler(({ context, errors, signal }) =>
    Effect.runPromise(
      Effect.gen(function* () {
        if (
          context.servico !== "recomendacao" ||
          (context.fato.tipo !== "matricula.criada" &&
            context.fato.tipo !== "aula.concluida" &&
            context.fato.tipo !== "curso.concluido" &&
            context.fato.tipo !== "trilha.concluida" &&
            context.fato.tipo !== "sinal.recebido")
        )
          return yield* Effect.fail(errors.SEM_PERMISSAO());
        const capacidade = context.capacidadeServico;
        if (capacidade === null)
          return yield* Effect.fail(errors.SEM_PERMISSAO());
        // A falha da leitura do vínculo (erro do contrato) sobe como está.
        const vinculo = yield* Effect.tryPromise({
          try: () =>
            criarClienteVinculo({ capacidadeServico: capacidade })(
              undefined,
              signal === undefined ? {} : { signal },
            ),
          catch: (causa) => causa,
        });
        const atual = autenticar(capacidade);
        if (
          atual === null ||
          atual.servico !== context.servico ||
          atual.fato !== context.fato ||
          vinculo.situacao !== "ativo" ||
          vinculo.empresaId !== context.fato.empresa ||
          vinculo.usuarioId !== context.fato.payload.usuarioId
        )
          return yield* Effect.fail(errors.SEM_PERMISSAO());
        const aluno = yield* estado.aluno(vinculo.empresaId, vinculo.usuarioId);
        return [...aluno.matriculas].map(([cursoId, matricula]) => ({
          cursoId,
          concluidaEm:
            matricula.concluidaEm === null
              ? null
              : matricula.concluidaEm.toISOString(),
        }));
      }),
    ),
  ),
});
