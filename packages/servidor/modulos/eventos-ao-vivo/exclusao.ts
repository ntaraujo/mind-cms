import type { EventoPorTopico } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";
import { ingressosAoVivo, inscricoesAoVivo, presencasAoVivo } from "./schema";

export const excluirParticipacao = (
  tx: TransacaoComContexto,
  evento: EventoPorTopico["privacidade.exclusao_solicitada"],
) =>
  Effect.gen(function* () {
    for (const tabela of [presencasAoVivo, ingressosAoVivo, inscricoesAoVivo]) {
      yield* tx.consultas
        .delete(tabela)
        .where(
          and(
            eq(tabela.empresaId, evento.empresa),
            eq(tabela.usuarioId, evento.payload.usuarioId),
          ),
        );
    }
  });
