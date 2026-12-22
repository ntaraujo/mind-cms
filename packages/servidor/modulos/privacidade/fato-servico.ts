import {
  marcaAuditoria,
  FalhaNegacaoAuditada,
  privacidadeServicoContrato,
  type ClienteContrato,
  type ContextoInicialServico,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { exigirTitularNaoRemovido } from "./exclusao";

export const criarRotasPrivacidadePorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) => ({
  marcadorRecomendacao: comServico(
    privacidadeServicoContrato.marcadorRecomendacao,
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
                  privacidadeServicoContrato.marcadorRecomendacao[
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
            context.fato.tipo !== "sinal.recebido" &&
            context.fato.tipo !== "usuario.removido" &&
            context.fato.tipo !== "privacidade.exclusao_solicitada")
        )
          return yield* negar();

        const capacidade = context.capacidadeServico;
        if (capacidade === null) return yield* negar();
        const transacao = transacaoDaCapacidade(capacidade);
        if (
          transacao === null ||
          !("empresaId" in transacao.contexto) ||
          transacao.contexto.empresaId !== context.fato.empresa ||
          transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
            transacao
        )
          return yield* negar();
        const ativa = () =>
          transacaoDaCapacidade(capacidade) === transacao &&
          transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) ===
            transacao;
        yield* auditar("leitura_sensivel");
        if (!ativa()) return yield* negar();

        const situacao = yield* exigirTitularNaoRemovido(transacao, {
          empresaId: context.fato.empresa,
          usuarioId: context.fato.payload.usuarioId,
        }).pipe(
          transacao.noNivelAtual,
          Effect.as({ situacao: "nao_marcado" } as const),
          Effect.catchTag("TitularRemovido", () =>
            Effect.succeed({ situacao: "marcado" } as const),
          ),
        );

        if (!ativa()) return yield* negar();
        return situacao;
      }),
      { signal },
    ),
  ),
});
