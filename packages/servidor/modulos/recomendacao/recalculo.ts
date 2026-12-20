import { decidirRecomendacao } from "@mind/contrato";
import { Clock, Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";
import {
  bloquearPrioridade,
  lerDadosRecomendacao,
  lerPerfil,
  registrarPrioridade,
  type RecorteAluno,
} from "./repositorio";

export type FontesDoRecalculo = Pick<
  Parameters<typeof decidirRecomendacao>[0],
  "jornadas" | "atribuicoes" | "concluidos" | "iniciados"
>;

/**
 * O chamador abre a transação no recorte verificado. A fonte é chamada com a
 * linha bloqueada e devolve dados atuais, já autorizados, não uma sessão.
 */
export const recalcularPrioridade = <E, R>(
  tx: TransacaoComContexto,
  recorte: RecorteAluno,
  carregar: () => Effect.Effect<FontesDoRecalculo, E, R>,
) =>
  Effect.gen(function* () {
    const bloqueadaEm = new Date(yield* Clock.currentTimeMillis).toISOString();
    const anterior = yield* bloquearPrioridade(tx, recorte, bloqueadaEm);
    const agora = new Date(yield* Clock.currentTimeMillis).toISOString();
    const fontes = yield* carregar();
    const dados = yield* lerDadosRecomendacao(tx, recorte);
    const perfil = yield* lerPerfil(tx, recorte);
    const decisao = decidirRecomendacao({ ...fontes, ...dados, perfil, agora });
    yield* registrarPrioridade(
      tx,
      recorte,
      agora,
      anterior,
      decisao.primeiraPrioridade,
    );
    return decisao;
  });
