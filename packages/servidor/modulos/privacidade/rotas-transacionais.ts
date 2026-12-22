import {
  type ConsentimentoId,
  ContextoTitularNecessario,
  verificarConsentimentoCheckinTransacional,
  verificarTitularAtivoTransacional,
} from "@mind/contrato";
import { ORPCError, createRouterClient } from "@orpc/server";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { type Context, Effect } from "effect";
import { isSqlError } from "effect/sql/SqlError";

import {
  FalhaBloqueioBanco,
  type AutorizacaoTransacao,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { criarDefinidorTransacaoTitular } from "../../src/rotas/contexto-transacao";
import { verificarConsentimentoCheckin } from "./consentimentos";
import { exigirTitularNaoRemovido } from "./exclusao";

export const verificarTitularAtivo = (tx: TransacaoComContexto) => {
  const { capacidade, autenticar } = tx.autorizacao;
  const rota = criarDefinidorTransacaoTitular(autenticar)(
    verificarTitularAtivoTransacional,
  ).handler(({ context, signal }) =>
    Effect.runPromise(
      exigirTitularNaoRemovido(context.transacao, context).pipe(
        context.transacao.noNivelAtual,
        Effect.as(true),
        Effect.catchTag("TitularRemovido", () => Effect.succeed(false)),
        Effect.mapError(
          (cause) => new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
        ),
      ),
      { signal },
    ),
  );
  const cliente = createRouterClient(rota, {
    context: { capacidadeTransacao: capacidade },
  });
  return Effect.tryPromise({
    try: (signal) => cliente(undefined, { signal }),
    catch: (cause) => {
      if (cause instanceof ORPCError) {
        const original = cause.cause;
        if (
          original instanceof EffectDrizzleQueryError ||
          isSqlError(original) ||
          original instanceof FalhaBloqueioBanco
        ) {
          return original;
        }
        return cause;
      }
      return new ORPCError("INTERNAL_SERVER_ERROR", { cause });
    },
  });
};

export const criarRotaConsentimentoCheckin = (
  autenticar: AutorizacaoTransacao["autenticar"],
  contextoTransacao: Context.Context<never>,
) =>
  criarDefinidorTransacaoTitular(autenticar)(
    verificarConsentimentoCheckinTransacional,
  ).handler(({ context, input }) =>
    Effect.runPromiseWith(contextoTransacao)(
      verificarConsentimentoCheckin(
        context.transacao,
        input.consentimentoId,
      ).pipe(
        Effect.mapError(
          (cause) => new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
        ),
      ),
    ),
  );

export const criarClienteConsentimentoCheckin =
  (transacao: TransacaoComContexto) => (consentimentoId: ConsentimentoId) =>
    Effect.gen(function* () {
      const contextoTransacao = yield* Effect.context();
      const { capacidade, autenticar } = transacao.autorizacao;
      const cliente = createRouterClient(
        criarRotaConsentimentoCheckin(autenticar, contextoTransacao),
        {
          context: { capacidadeTransacao: capacidade },
        },
      );
      return yield* Effect.tryPromise({
        try: () => cliente({ consentimentoId }),
        catch: (cause) => {
          if (cause instanceof ORPCError) {
            const original = cause.cause;
            if (
              original instanceof EffectDrizzleQueryError ||
              isSqlError(original) ||
              original instanceof FalhaBloqueioBanco ||
              original instanceof ContextoTitularNecessario
            ) {
              return original;
            }
            return cause;
          }
          return new ORPCError("INTERNAL_SERVER_ERROR", { cause });
        },
      });
    });
