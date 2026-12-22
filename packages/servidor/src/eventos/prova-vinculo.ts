import * as Drizzle from "@alchemy.run/drizzle/Postgres";
import type { ConsumidorRecebimento, EventoDominio } from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Redacted } from "effect";

import { alvoVinculoPorFato } from "../../modulos/identidade/autorizacao-vinculo";
import { obrigacoesEvento } from "../banco/schema";

export const prepararProvaVinculo = (
  conexao: Redacted.Redacted<string>,
  fato: EventoDominio,
  servico: ConsumidorRecebimento,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      if (
        servico !== "progresso" &&
        servico !== "recomendacao" &&
        servico !== "notificacoes"
      )
        return null;
      const alvo = alvoVinculoPorFato({ servico, fato });
      if (alvo.situacao === "nao_autorizado") return null;
      const tentativa = crypto.randomUUID();
      const utf8 = new TextEncoder();
      const mensagem = [
        "identidade.vinculoPorFato",
        fato.id,
        servico,
        fato.tipo,
        alvo.empresaId,
        alvo.usuarioId,
        tentativa,
      ]
        .map((campo) => `${utf8.encode(campo).length}:${campo}`)
        .join("");
      const digest = yield* Effect.tryPromise(() =>
        crypto.subtle.digest("SHA-256", utf8.encode(mensagem)),
      );
      const provaVinculo = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const db = yield* Drizzle.Postgres(Effect.succeed(conexao), {
        client: { prepare: false },
      });
      const [pendente] = yield* db.transaction((tx) =>
        Effect.gen(function* () {
          yield* tx.execute(
            sql`select set_config('app.empresa_id', ${alvo.empresaId}, true), set_config('app.vinculo_evento', ${fato.id}, true), set_config('app.vinculo_consumidor', ${servico}, true), set_config('lock_timeout', '3000', true)`,
          );
          return yield* tx
            .update(obrigacoesEvento)
            .set({ provaVinculo })
            .where(
              and(
                eq(obrigacoesEvento.eventoId, fato.id),
                eq(obrigacoesEvento.consumidor, servico),
                eq(obrigacoesEvento.empresaId, alvo.empresaId),
                eq(obrigacoesEvento.tipo, fato.tipo),
                eq(obrigacoesEvento.estado, "pendente"),
              ),
            )
            .returning({ id: obrigacoesEvento.eventoId });
        }),
      );
      return pendente === undefined
        ? null
        : { resumo: provaVinculo, segredo: Redacted.make(tentativa) };
    }),
  ).pipe(Effect.timeout("5 seconds"));
