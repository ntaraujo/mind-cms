import type { EventoPorTopico } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";
import { aulas, certificados, matriculas, metas, reflexoes } from "./schema";

export const excluirProgresso = (
  tx: TransacaoComContexto,
  evento: EventoPorTopico["privacidade.exclusao_solicitada"],
) =>
  Effect.gen(function* () {
    for (const tabela of [aulas, certificados, reflexoes, metas, matriculas]) {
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
