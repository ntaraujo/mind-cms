import { privacidadeServicoContrato } from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { exigirTitularNaoRemovido } from "./exclusao";

export const criarRotasPrivacidadePorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
) => ({
  marcadorRecomendacao: comServico(
    privacidadeServicoContrato.marcadorRecomendacao,
  ).handler(({ context, errors, signal }) =>
    Effect.runPromise(
      Effect.gen(function* () {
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
          return yield* Effect.fail(errors.SEM_PERMISSAO());

        const capacidade = context.capacidadeServico;
        if (capacidade === null)
          return yield* Effect.fail(errors.SEM_PERMISSAO());
        const transacao = transacaoDaCapacidade(capacidade);
        if (
          transacao === null ||
          !("empresaId" in transacao.contexto) ||
          transacao.contexto.empresaId !== context.fato.empresa ||
          transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
            transacao
        )
          return yield* Effect.fail(errors.SEM_PERMISSAO());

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

        if (
          transacaoDaCapacidade(capacidade) !== transacao ||
          transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
            transacao
        )
          return yield* Effect.fail(errors.SEM_PERMISSAO());
        return situacao;
      }),
      { signal },
    ),
  ),
});
