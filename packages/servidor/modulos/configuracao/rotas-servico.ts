import {
  marcaAuditoria,
  configuracaoServicoContrato,
  FalhaNegacaoAuditada,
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
      ({ context, errors, signal }) => {
        const contexto = { capacidadeServico: context.capacidadeServico };
        const auditar = criarClienteAuditoria(contexto);
        const negar = () => {
          const negacao = errors.SEM_PERMISSAO();
          return Effect.tryPromise({
            try: () =>
              auditar({
                acao: "acesso_negado",
                recurso:
                  configuracaoServicoContrato.atribuicoesRecomendacao[
                    marcaAuditoria
                  ].recurso,
              }),
            catch: (causa) =>
              new ORPCError("INTERNAL_SERVER_ERROR", {
                cause: new FalhaNegacaoAuditada(
                  negacao,
                  new ORPCError("FALHA_AUDITORIA_LOCAL", { cause: causa }),
                ),
              }),
          }).pipe(Effect.andThen(Effect.fail(negacao)));
        };
        const capacidade = context.capacidadeServico;
        return Effect.runPromise(
          Effect.gen(function* () {
            if (
              context.servico !== "recomendacao" ||
              (context.fato.tipo !== "matricula.criada" &&
                context.fato.tipo !== "aula.concluida" &&
                context.fato.tipo !== "curso.concluido" &&
                context.fato.tipo !== "trilha.concluida" &&
                context.fato.tipo !== "sinal.recebido")
            )
              return yield* negar();
            // Fronteira com o cliente oRPC do vínculo: a falha sobe com a causa.
            const vinculo = yield* Effect.tryPromise({
              try: () => criarClienteVinculo(contexto)(),
              catch: (causa) => causa,
            });
            if (vinculo.situacao === "ausente") return yield* negar();
            yield* Effect.tryPromise({
              try: () =>
                auditar({
                  acao: "leitura_sensivel",
                  recurso:
                    configuracaoServicoContrato.atribuicoesRecomendacao[
                      marcaAuditoria
                    ].recurso,
                }),
              catch: (causa) => causa,
            });
            const transacao =
              capacidade === null ? null : transacaoDaCapacidade(capacidade);
            if (
              transacao === null ||
              !("empresaId" in transacao.contexto) ||
              transacao.contexto.empresaId !== vinculo.empresaId
            )
              return yield* negar();
            const { registros, agora } = yield* lerConfiguracaoPorFato(
              transacao,
              vinculo,
            ).pipe(transacao.noNivelAtual);
            return resolverAtribuicoesRecomendacao(registros, agora);
          }),
          { signal },
        );
      },
    ),
  };
};
