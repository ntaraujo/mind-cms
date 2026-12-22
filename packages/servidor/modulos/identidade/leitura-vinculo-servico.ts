import type { ContextoServico } from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect, Redacted } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { ErroIdentidade } from "./auth";

export const criarLeituraVinculoAtivo =
  (transacao: TransacaoComContexto) =>
  ({ fato, servico }: ContextoServico, prova: Redacted.Redacted<string>) =>
    transacao
      .transacaoAninhada((tx) =>
        Effect.gen(function* () {
          const resultado = yield* tx.consultas.execute(
            sql`select public.identidade_vinculo_ativo(${fato.id}, ${servico}, ${Redacted.value(prova)}) as ativo`,
          );
          const [linha] = resultado.rows;
          if (linha === undefined || typeof linha["ativo"] !== "boolean") {
            return yield* new ErroIdentidade({
              causa: new Error("Resultado inválido de leitura de vínculo"),
            });
          }
          return linha["ativo"];
        }),
      )
      .pipe(
        Effect.mapError((causa) =>
          causa instanceof ErroIdentidade
            ? causa
            : new ErroIdentidade({ causa }),
        ),
      );
