import type { EventoDominio } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { ehNotificacaoIndividual } from "../../modulos/notificacoes/consumidor";
import { obrigacoesEvento, type ConsumidorRecebimento } from "../banco/schema";
import type { TransacaoComContexto } from "../banco/servico";
import { ehFatoIndividualRecomendacao } from "./recomendacao";

export const obrigacoesDoEvento = (evento: EventoDominio) => {
  const nomes: ConsumidorRecebimento[] = [
    "integracoes",
    "privacidade",
    "progresso",
    "metricas",
    "tutor",
  ];
  if (ehNotificacaoIndividual(evento)) nomes.push("notificacoes");
  if (ehFatoIndividualRecomendacao(evento)) nomes.push("recomendacao");
  return nomes;
};

export const arbitrarRecebimento = (
  tx: TransacaoComContexto,
  evento: EventoDominio,
  consumidor: ConsumidorRecebimento,
  destino: "confirmada" | "esgotada",
) =>
  Effect.gen(function* () {
    const chave = and(
      eq(obrigacoesEvento.eventoId, evento.id),
      eq(obrigacoesEvento.consumidor, consumidor),
    );
    const [vitoria] = yield* tx.consultas
      .update(obrigacoesEvento)
      .set({ estado: destino })
      .where(and(chave, eq(obrigacoesEvento.estado, "pendente")))
      .returning({ id: obrigacoesEvento.eventoId });
    if (vitoria !== undefined) return "venceu" as const;
    const [atual] = yield* tx.consultas
      .select({ estado: obrigacoesEvento.estado })
      .from(obrigacoesEvento)
      .where(chave);
    if (atual === undefined || atual.estado === "pendente")
      return yield* Effect.fail(new Error("Obrigação sem decisão"));
    return atual.estado;
  });
