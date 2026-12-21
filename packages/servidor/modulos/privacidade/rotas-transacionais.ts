import {
  ContextoTitularNecessario,
  verificarConsentimentoCheckinTransacional,
} from "@mind/contrato";
import { ORPCError, createRouterClient } from "@orpc/server";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Effect } from "effect";
import { isSqlError } from "effect/sql/SqlError";

import {
  FalhaBloqueioBanco,
  type AutorizacaoTransacao,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { criarDefinidorTransacaoTitular } from "../../src/rotas/contexto-transacao";
import { verificarConsentimentoCheckin } from "./consentimentos";

export const criarRotaConsentimentoCheckin = (
  autenticar: AutorizacaoTransacao["autenticar"],
) =>
  criarDefinidorTransacaoTitular(autenticar)(
    verificarConsentimentoCheckinTransacional,
  ).handler(({ context, input }) =>
    Effect.runPromise(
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

export const criarClienteConsentimentoCheckin = (
  transacao: TransacaoComContexto,
) => {
  const { capacidade, autenticar } = transacao.autorizacao;
  const cliente = createRouterClient(
    criarRotaConsentimentoCheckin(autenticar),
    {
      context: { capacidadeTransacao: capacidade },
    },
  );
  return (consentimentoId: Parameters<typeof cliente>[0]["consentimentoId"]) =>
    Effect.tryPromise({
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
};
