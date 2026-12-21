import {
  configuracaoServicoContrato,
  resolverAtribuicoesRecomendacao,
  type ClienteContrato,
  type ContextoInicialServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { lerConfiguracaoPorFato } from "./servico";

export const criarRotasConfiguracaoPorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) => {
  const rotaAtribuicoes = configuracaoServicoContrato.atribuicoesRecomendacao;
  return {
    atribuicoesRecomendacao: comServico(rotaAtribuicoes).handler(
      async ({ context, errors, signal }) => {
        const contexto = { capacidadeServico: context.capacidadeServico };
        const auditar = criarClienteAuditoria(contexto);
        const negar = () => {
          const negacao = errors.SEM_PERMISSAO();
          return Effect.runPromise(
            Effect.tryPromise({
              try: () =>
                auditar({
                  acao: "acesso_negado",
                  recurso: "configuracao.atribuicoesRecomendacao",
                }),
              catch: (causa) =>
                new ORPCError("INTERNAL_SERVER_ERROR", {
                  cause: new AggregateError([negacao, causa]),
                }),
            }).pipe(Effect.andThen(Effect.fail(negacao))),
          );
        };
        if (
          context.servico !== "recomendacao" ||
          (context.fato.tipo !== "matricula.criada" &&
            context.fato.tipo !== "aula.concluida" &&
            context.fato.tipo !== "curso.concluido" &&
            context.fato.tipo !== "trilha.concluida" &&
            context.fato.tipo !== "sinal.recebido")
        )
          return negar();
        const vinculo = await criarClienteVinculo(contexto)();
        if (vinculo.situacao === "ausente") return negar();
        if (context.capacidadeServico === null) return negar();
        const transacao = transacaoDaCapacidade(context.capacidadeServico);
        if (transacao === null) return negar();
        const { registros, agora } = await Effect.runPromise(
          lerConfiguracaoPorFato(transacao, vinculo),
          { signal },
        );
        return resolverAtribuicoesRecomendacao(registros, agora);
      },
    ),
  };
};
