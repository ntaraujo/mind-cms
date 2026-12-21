import {
  configuracaoServicoContrato,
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
  ).handler(async ({ context, errors }) => {
    const contexto = { capacidadeServico: context.capacidadeServico };
    const negar = async () => {
      const negacao = errors.SEM_PERMISSAO();
      await Effect.runPromise(
        Effect.tryPromise({
          try: () =>
            criarClienteAuditoria(contexto)({
              acao: "acesso_negado",
              recurso: "configuracao.atribuicoesRecomendacao",
            }),
          catch: (causa) =>
            new ORPCError("INTERNAL_SERVER_ERROR", {
              cause: new AggregateError([negacao, causa]),
            }),
        }),
      );
      throw negacao;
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
    const atual = autenticar(context.capacidadeServico);
    if (
      atual === null ||
      atual.servico !== context.servico ||
      atual.fato !== context.fato
    )
      return negar();
    const registros = configuracao.candidatos({
      empresaId: vinculo.empresaId,
      alunoId: vinculo.usuarioId,
      recorte: null,
    });
    return resolverAtribuicoesRecomendacao(registros, Date.now());
  }),
});
