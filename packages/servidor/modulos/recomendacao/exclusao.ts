import type { EventoDominio } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import {
  recomendacaoPerfis,
  recomendacaoRecebimentos,
  recomendacaoSinais,
  recomendacoesCalculadas,
} from "./schema";

export class ContextoExclusaoRecomendacaoInvalido extends Data.TaggedError(
  "ContextoExclusaoRecomendacaoInvalido",
)<{}> {}

export const excluirTitularRecomendacao = (
  tx: TransacaoComContexto,
  evento: Extract<
    EventoDominio,
    { tipo: "usuario.removido" | "privacidade.exclusao_solicitada" }
  >,
) =>
  Effect.gen(function* () {
    const {
      empresa,
      payload: { usuarioId },
    } = evento;
    const contexto = tx.contexto;
    if ("escopo" in contexto || contexto.empresaId !== empresa)
      return yield* new ContextoExclusaoRecomendacaoInvalido();

    yield* tx.consultas
      .delete(recomendacaoRecebimentos)
      .where(
        and(
          eq(recomendacaoRecebimentos.empresaId, empresa),
          eq(recomendacaoRecebimentos.usuarioId, usuarioId),
        ),
      );
    yield* tx.consultas
      .delete(recomendacaoSinais)
      .where(
        and(
          eq(recomendacaoSinais.empresaId, empresa),
          eq(recomendacaoSinais.usuarioId, usuarioId),
        ),
      );
    yield* tx.consultas
      .delete(recomendacaoPerfis)
      .where(
        and(
          eq(recomendacaoPerfis.empresaId, empresa),
          eq(recomendacaoPerfis.usuarioId, usuarioId),
        ),
      );
    yield* tx.consultas
      .delete(recomendacoesCalculadas)
      .where(
        and(
          eq(recomendacoesCalculadas.empresaId, empresa),
          eq(recomendacoesCalculadas.usuarioId, usuarioId),
        ),
      );
  });
