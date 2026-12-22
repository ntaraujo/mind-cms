import {
  marcaAuditoria,
  configuracaoServicoContrato,
  FalhaNegacaoAuditada,
  resolverAtribuicoesRecomendacao,
  type ClienteContrato,
  type ContextoInicialServico,
  type ContextoServico,
  type VinculoPorFatoCliente,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { criarMockConfiguracao } from "./configuracao";
import type { Definidores } from "./contexto";

export const criarRotasConfiguracaoPorFatoMock = (
  comServico: Definidores["comServico"],
  configuracao: ReturnType<typeof criarMockConfiguracao>,
  autenticar: (capacidade: object) => ContextoServico | null,
  criarClienteVinculo: (
    contexto: ContextoInicialServico,
  ) => VinculoPorFatoCliente,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) => ({
  atribuicoesRecomendacao: comServico(
    configuracaoServicoContrato.atribuicoesRecomendacao,
  ).handler(({ context, errors }) => {
    const contexto = { capacidadeServico: context.capacidadeServico };
    const negar = () => {
      const negacao = errors.SEM_PERMISSAO();
      return Effect.tryPromise({
        try: () =>
          criarClienteAuditoria(contexto)({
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
            criarClienteAuditoria(contexto)({
              acao: "leitura_sensivel",
              recurso:
                configuracaoServicoContrato.atribuicoesRecomendacao[
                  marcaAuditoria
                ].recurso,
            }),
          catch: (causa) => causa,
        });
        if (context.capacidadeServico === null) return yield* negar();
        const atual = autenticar(context.capacidadeServico);
        if (
          atual === null ||
          atual.servico !== context.servico ||
          atual.fato !== context.fato
        )
          return yield* negar();
        const registros = configuracao.candidatos({
          empresaId: vinculo.empresaId,
          alunoId: vinculo.usuarioId,
          recorte: null,
        });
        return resolverAtribuicoesRecomendacao(registros, Date.now());
      }),
    );
  }),
});
