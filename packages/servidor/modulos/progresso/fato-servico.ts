import {
  progressoServicoContrato,
  type ContextoInicialServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { matriculas } from "./schema";

class EscopoProgressoNaoRetornado extends Data.TaggedError(
  "EscopoProgressoNaoRetornado",
)<{}> {}

export const criarRotasProgressoPorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
) => ({
  matriculasRecomendacao: comServico(
    progressoServicoContrato.matriculasRecomendacao,
  ).handler(async ({ context, errors, signal }) => {
    if (
      context.servico !== "recomendacao" ||
      (context.fato.tipo !== "matricula.criada" &&
        context.fato.tipo !== "aula.concluida" &&
        context.fato.tipo !== "curso.concluido" &&
        context.fato.tipo !== "trilha.concluida" &&
        context.fato.tipo !== "sinal.recebido")
    )
      throw errors.SEM_PERMISSAO();
    const capacidade = context.capacidadeServico;
    if (capacidade === null) throw errors.SEM_PERMISSAO();
    const transacao = transacaoDaCapacidade(capacidade);
    if (
      transacao === null ||
      !("empresaId" in transacao.contexto) ||
      transacao.contexto.empresaId !== context.fato.empresa ||
      transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
        transacao
    )
      throw errors.SEM_PERMISSAO();
    const vinculo = await criarClienteVinculo({
      capacidadeServico: capacidade,
    })(undefined, signal === undefined ? {} : { signal });
    if (
      vinculo.situacao !== "ativo" ||
      vinculo.empresaId !== context.fato.empresa ||
      vinculo.usuarioId !== context.fato.payload.usuarioId ||
      transacaoDaCapacidade(capacidade) !== transacao ||
      transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
        transacao
    )
      throw errors.SEM_PERMISSAO();
    return Effect.runPromise(
      transacao.transacaoAninhada((tx) =>
        Effect.gen(function* () {
          const resultado = yield* tx.consultas.execute<{
            escopo: string;
          }>(sql`select current_setting('app.escopo', true) as escopo`);
          const [anterior] = resultado.rows;
          if (anterior === undefined)
            return yield* new EscopoProgressoNaoRetornado();
          const escopo = `progresso-recomendacao:${vinculo.usuarioId}`;
          yield* tx.consultas.execute(
            sql`select set_config('app.escopo', ${escopo}, true)`,
          );
          const registros = yield* tx.consultas
            .select({
              cursoId: matriculas.cursoId,
              concluidaEm: matriculas.concluidaEm,
            })
            .from(matriculas)
            .where(
              and(
                eq(matriculas.empresaId, vinculo.empresaId),
                eq(matriculas.usuarioId, vinculo.usuarioId),
              ),
            );
          yield* tx.consultas.execute(
            sql`select set_config('app.escopo', ${anterior.escopo}, true)`,
          );
          return registros.map(({ cursoId, concluidaEm }) => ({
            cursoId,
            concluidaEm:
              concluidaEm === null ? null : concluidaEm.toISOString(),
          }));
        }),
      ),
      { signal },
    );
  }),
});
