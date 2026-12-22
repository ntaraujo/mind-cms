import {
  marcaAuditoria,
  FalhaNegacaoAuditada,
  progressoServicoContrato,
  type ClienteContrato,
  type ContextoInicialServico,
  type ContextoServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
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
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) => ({
  matriculasRecomendacao: comServico(
    progressoServicoContrato.matriculasRecomendacao,
  ).handler(({ context, errors, signal }) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const registrar = criarClienteAuditoria({
          capacidadeServico: context.capacidadeServico,
        });
        const auditar = (acao: "acesso_negado" | "leitura_sensivel") =>
          Effect.tryPromise({
            try: () =>
              registrar({
                acao,
                recurso:
                  progressoServicoContrato.matriculasRecomendacao[
                    marcaAuditoria
                  ].recurso,
              }),
            catch: (causa) => causa,
          });
        const negar = () => {
          const negacao = errors.SEM_PERMISSAO();
          return auditar("acesso_negado").pipe(
            Effect.mapError(
              (cause) =>
                new ORPCError("INTERNAL_SERVER_ERROR", {
                  cause: new FalhaNegacaoAuditada(
                    negacao,
                    new ORPCError("FALHA_AUDITORIA_LOCAL", { cause }),
                  ),
                }),
            ),
            Effect.andThen(Effect.fail(negacao)),
          );
        };
        if (
          context.servico !== "recomendacao" ||
          (context.fato.tipo !== "matricula.criada" &&
            context.fato.tipo !== "aula.concluida" &&
            context.fato.tipo !== "curso.concluido" &&
            context.fato.tipo !== "trilha.concluida" &&
            context.fato.tipo !== "sinal.recebido")
        )
          return yield* negar();
        const capacidade = context.capacidadeServico;
        if (capacidade === null) return yield* negar();
        // A falha da leitura do vínculo (erro do contrato) sobe como está.
        const vinculo = yield* Effect.tryPromise({
          try: () =>
            criarClienteVinculo({ capacidadeServico: capacidade })(
              undefined,
              signal === undefined ? {} : { signal },
            ),
          catch: (causa) => causa,
        });
        if (
          vinculo.situacao !== "ativo" ||
          vinculo.empresaId !== context.fato.empresa ||
          vinculo.usuarioId !== context.fato.payload.usuarioId
        )
          return yield* negar();
        yield* auditar("leitura_sensivel");
        const atual = autenticar(capacidade);
        if (
          atual === null ||
          atual.servico !== context.servico ||
          atual.fato !== context.fato
        )
          return yield* negar();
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
