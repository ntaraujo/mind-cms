import { leiturasConsumidor } from "@mind/contrato";
import { Data, Effect } from "effect";
import { excluirNotificacoes } from "../../modulos/notificacoes/exclusao";

import { consumirNotificacao } from "../../modulos/notificacoes/consumidor";
import type { RepositorioNotificacoes } from "../../modulos/notificacoes/portas";
import { criarClientesServicoDaTentativa } from "../rotas/clientes-servico";
import type { ConsumidorEvento } from "./consumidor";
import type { verificarTitularAtivo } from "../../modulos/privacidade/rotas-transacionais";

export class AutorizacaoNotificacoesInvalida extends Data.TaggedError(
  "AutorizacaoNotificacoesInvalida",
)<{}> {}

export const criarConsumidorNotificacoes = (
  repositorio: RepositorioNotificacoes,
  resolver: Parameters<typeof criarClientesServicoDaTentativa>[1],
  auditar: Parameters<typeof criarClientesServicoDaTentativa>[2],
  titularAtivo: typeof verificarTitularAtivo,
): ConsumidorEvento<"notificacoes"> => ({
  nome: "notificacoes",
  consumir: (transacao, evento, executarComoServico) => {
    if (evento.tipo === "privacidade.exclusao_solicitada")
      return excluirNotificacoes(transacao, evento);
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
          clientes.auditoria(leiturasConsumidor.dadosDeEntrega, { signal }),
        ).pipe(Effect.timeout("5 seconds"));
        if (autorizacao.transacaoDaCapacidade(capacidade) !== transacao)
          return yield* new AutorizacaoNotificacoesInvalida();
        const ativo = yield* titularAtivo(transacao).pipe(
          Effect.timeout("5 seconds"),
        );
        if (autorizacao.transacaoDaCapacidade(capacidade) !== transacao)
          return yield* new AutorizacaoNotificacoesInvalida();
        if (!ativo) return;
        return yield* consumirNotificacao(transacao, evento, repositorio, {
          lembreteDaAula: () =>
            Effect.tryPromise((signal) =>
              clientes.conteudo.lembretePorConclusao(undefined, { signal }),
            ),
        });
      }),
    );
  },
});
