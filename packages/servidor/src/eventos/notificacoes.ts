import { Data, Effect } from "effect";
import type { EventoDominio } from "@mind/contrato";

import {
  consumirNotificacao,
  ehFatoNotificacao,
} from "../../modulos/notificacoes/consumidor";
import type {
  FontesNotificacoes,
  RepositorioNotificacoes,
} from "../../modulos/notificacoes/portas";
import { criarClientesServicoDaTentativa } from "../rotas/clientes-servico";
import type { ConsumidorEvento, ExecutarComoServico } from "./consumidor";

type AutorizacaoTentativa = Parameters<Parameters<ExecutarComoServico>[1]>[0];

export class AutorizacaoNotificacoesInvalida extends Data.TaggedError(
  "AutorizacaoNotificacoesInvalida",
)<{}> {}

export class FatoNaoTratadoNotificacoes extends Data.TaggedError(
  "FatoNaoTratadoNotificacoes",
)<{ readonly tipo: EventoDominio["tipo"] }> {}

export const criarConsumidorNotificacoes = (
  repositorio: RepositorioNotificacoes,
  criarAlunosElegiveis: (
    autorizacao: AutorizacaoTentativa,
  ) => FontesNotificacoes["alunosElegiveis"],
  resolver: Parameters<typeof criarClientesServicoDaTentativa>[1],
  auditar: Parameters<typeof criarClientesServicoDaTentativa>[2],
): ConsumidorEvento => ({
  nome: "notificacoes",
  consumir: (transacao, evento, executarComoServico) => {
    if (!ehFatoNotificacao(evento)) {
      return Effect.fail(new FatoNaoTratadoNotificacoes({ tipo: evento.tipo }));
    }
    return executarComoServico("notificacoes", (autorizacao) =>
      Effect.gen(function* () {
        const capacidade = autorizacao.contexto.capacidadeServico;
        const contexto =
          capacidade === null ? null : autorizacao.autenticar(capacidade);
        if (
          capacidade === null ||
          contexto === null ||
          contexto.servico !== "notificacoes" ||
          contexto.fato !== evento ||
          autorizacao.transacaoDaCapacidade(capacidade) !== transacao
        )
          return yield* new AutorizacaoNotificacoesInvalida();
        const clientes = criarClientesServicoDaTentativa(
          autorizacao,
          resolver,
          auditar,
        );
        yield* Effect.tryPromise((signal) =>
          clientes.auditoria(
            {
              acao: "leitura_sensivel",
              recurso: "notificacoes.dadosDeEntrega",
            },
            { signal },
          ),
        ).pipe(Effect.timeout("5 seconds"));
        if (autorizacao.transacaoDaCapacidade(capacidade) !== transacao)
          return yield* new AutorizacaoNotificacoesInvalida();
        return yield* consumirNotificacao(transacao, evento, repositorio, {
          alunosElegiveis: (agenda) =>
            criarAlunosElegiveis(autorizacao)(agenda),
          lembreteDaAula: () =>
            Effect.tryPromise((signal) =>
              clientes.conteudo.lembretePorConclusao(undefined, { signal }),
            ),
        });
      }),
    );
  },
});
