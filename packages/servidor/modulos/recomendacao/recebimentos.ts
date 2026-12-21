import type { EventoDominioId } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { FatoRecomendacao } from "./consumidor";
import type { AlvoRecomendacao } from "./repositorio";
import { recomendacaoRecebimentos } from "./schema";

export class RecebimentoRecomendacaoAusente extends Data.TaggedError(
  "RecebimentoRecomendacaoAusente",
)<{
  readonly eventoId: EventoDominioId;
  readonly alvo: AlvoRecomendacao;
}> {}

const chaveRecebimento = (fato: FatoRecomendacao, alvo: AlvoRecomendacao) =>
  and(
    eq(recomendacaoRecebimentos.eventoId, fato.id),
    eq(recomendacaoRecebimentos.empresaId, alvo.empresaId),
    eq(recomendacaoRecebimentos.usuarioId, alvo.usuarioId),
  );

export const receberRecomendacao = (
  tx: TransacaoComContexto,
  fato: FatoRecomendacao,
  alvo: AlvoRecomendacao,
) =>
  Effect.gen(function* () {
    const inseridos = yield* tx.consultas
      .insert(recomendacaoRecebimentos)
      .values({ eventoId: fato.id, ...alvo })
      .onConflictDoNothing({
        target: [
          recomendacaoRecebimentos.eventoId,
          recomendacaoRecebimentos.empresaId,
          recomendacaoRecebimentos.usuarioId,
        ],
      })
      .returning({ eventoId: recomendacaoRecebimentos.eventoId });
    if (inseridos.length === 1) return { estado: "novo" } as const;
    const [recibo] = yield* tx.consultas
      .select({ saidaId: recomendacaoRecebimentos.saidaId })
      .from(recomendacaoRecebimentos)
      .where(chaveRecebimento(fato, alvo));
    if (recibo === undefined)
      return yield* new RecebimentoRecomendacaoAusente({
        eventoId: fato.id,
        alvo,
      });
    return { estado: "reentregue", saidaId: recibo.saidaId } as const;
  });

export const associarSaidaRecomendacao = (
  tx: TransacaoComContexto,
  fato: FatoRecomendacao,
  alvo: AlvoRecomendacao,
  saidaId: EventoDominioId,
) =>
  Effect.gen(function* () {
    const atualizados = yield* tx.consultas
      .update(recomendacaoRecebimentos)
      .set({ saidaId })
      .where(chaveRecebimento(fato, alvo))
      .returning({ eventoId: recomendacaoRecebimentos.eventoId });
    if (atualizados.length !== 1)
      return yield* new RecebimentoRecomendacaoAusente({
        eventoId: fato.id,
        alvo,
      });
  });
