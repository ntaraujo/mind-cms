import type {
  ConsumidorRecebimento,
  EventoDominio,
  EventoDominioId,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import { obrigacoesEvento } from "../banco/schema";
import type { TransacaoComContexto } from "../banco/servico";

export { obrigacoesDoEvento } from "@mind/contrato";

type Destino = Exclude<typeof obrigacoesEvento.$inferSelect.estado, "pendente">;

export class ObrigacaoSemDecisao extends Data.TaggedError(
  "ObrigacaoSemDecisao",
)<{
  readonly eventoId: EventoDominioId;
  readonly consumidor: ConsumidorRecebimento;
  readonly destino: Destino;
  readonly motivo: "ausente" | "pendente";
}> {}

export const arbitrarRecebimento = (
  tx: TransacaoComContexto,
  evento: EventoDominio,
  consumidor: ConsumidorRecebimento,
  destino: Destino,
) =>
  Effect.gen(function* () {
    const chave = and(
      eq(obrigacoesEvento.eventoId, evento.id),
      eq(obrigacoesEvento.consumidor, consumidor),
    );
    const [alterada] = yield* tx.consultas
      .update(obrigacoesEvento)
      .set({ estado: destino })
      .where(and(chave, eq(obrigacoesEvento.estado, "pendente")))
      .returning({ eventoId: obrigacoesEvento.eventoId });
    if (alterada !== undefined) return "venceu" as const;

    const [anterior] = yield* tx.consultas
      .select({ estado: obrigacoesEvento.estado })
      .from(obrigacoesEvento)
      .where(chave);
    if (anterior === undefined || anterior.estado === "pendente")
      return yield* new ObrigacaoSemDecisao({
        eventoId: evento.id,
        consumidor,
        destino,
        motivo: anterior === undefined ? "ausente" : "pendente",
      });
    return anterior.estado;
  });
