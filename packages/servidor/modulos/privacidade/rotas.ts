import {
  contrato,
  descreverOrigemVisivel,
  type ContextoInicialServico,
  type EntradaAuditoriaServico,
  type PrazosTitular,
  type RemoverTitularCliente,
} from "@mind/contrato";
import { Cause, Effect, Result } from "effect";

import type { criarServicoBanco, ServicoBanco } from "../../src/banco/servico";
import { createRouterClient, implement, ORPCError } from "@orpc/server";
import {
  criarDefinidoresInternos,
  exigirSessao,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import { registrarAuditoriaServico } from "./auditoria-servico";
import {
  AcessoNegado,
  auditarRecusaTitularRemovido,
  EscopoAuditoriaNaoEncontrado,
  lerAuditoria,
  type ConsultarEmpresaParaAuditoria,
} from "./auditoria";
import { registrarConsentimento } from "./consentimentos";
import { lerContagensMascaramento, mascararTexto } from "./mascaramento";
import { lerMeusPedidos, lerMinhaPrivacidade } from "./minha-privacidade";
import { listarPedidosTitular } from "./pedidos-plataforma";
import { atenderPedidoTitular, criarPedidoTitular } from "./pedidos";

/** Roda a operação com o banco aberto; a falha da abertura sobe como está. */
type ExecutarPrivacidade = <A, E>(
  operacao: Effect.Effect<A, E, ServicoBanco>,
) => Effect.Effect<A, E | Effect.Error<ReturnType<typeof criarServicoBanco>>>;

export const criarRotaAuditoriaServico = (
  resolver: ResolvedorContextos,
  executar: ExecutarPrivacidade,
) =>
  criarDefinidoresInternos(resolver)
    .comServico(contrato.privacidade.registrarAuditoriaServico)
    .handler(({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const resultado = yield* executar(
            registrarAuditoriaServico(context, input).pipe(Effect.result),
          );
          if (Result.isFailure(resultado)) {
            const cause = resultado.failure;
            if (cause === "sem_empresa")
              return yield* Effect.fail(
                errors.AUDITORIA_SERVICO_SEM_EMPRESA({ cause }),
              );
            return yield* Effect.fail(
              errors.AUDITORIA_SERVICO_INDISPONIVEL({ cause }),
            );
          }
        }),
      ),
    );

export const criarClienteAuditoriaServico = (
  resolver: ResolvedorContextos,
  executar: ExecutarPrivacidade,
  contexto: ContextoInicialServico,
) => {
  const cliente = createRouterClient(
    criarRotaAuditoriaServico(resolver, executar),
    { context: contexto },
  );
  return (entrada: EntradaAuditoriaServico) =>
    Effect.tryPromise({
      try: () => cliente(entrada),
      catch: (cause) =>
        cause instanceof ORPCError
          ? cause
          : new ORPCError("INTERNAL_SERVER_ERROR", { cause }),
    });
};

export const criarRotasPrivacidade = (
  resolver: ResolvedorContextos,
  executar: ExecutarPrivacidade,
  prazos: PrazosTitular,
  removerTitular: RemoverTitularCliente,
  empresaExiste: ConsultarEmpresaParaAuditoria,
) => {
  const rotas = implement(
    contrato.privacidade satisfies import("@mind/contrato").RotasComAuditoriaPropria,
  ).use(exigirSessao(resolver));
  return {
    registrarAuditoriaServico: criarRotaAuditoriaServico(resolver, executar),
    mascararTexto: rotas.mascararTexto.handler(({ context, input }) =>
      Effect.runPromise(executar(mascararTexto(context, input))),
    ),
    registrarConsentimento: rotas.registrarConsentimento.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          executar(
            registrarConsentimento(context, input).pipe(
              Effect.catchTag("TitularRemovido", (cause) =>
                auditarRecusaTitularRemovido(
                  context,
                  "privacidade.registrarConsentimento",
                  errors.SEM_PERMISSAO({ cause }),
                ),
              ),
            ),
          ),
        ),
    ),
    criarPedidoTitular: rotas.criarPedidoTitular.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          executar(
            criarPedidoTitular(context, input, prazos).pipe(
              Effect.catchTag("TitularRemovido", (cause) =>
                auditarRecusaTitularRemovido(
                  context,
                  "privacidade.criarPedidoTitular",
                  errors.SEM_PERMISSAO({ cause }),
                ),
              ),
            ),
          ),
        ),
    ),
    atenderPedidoTitular: rotas.atenderPedidoTitular.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          executar(
            atenderPedidoTitular(context, input, removerTitular).pipe(
              Effect.catchTags({
                AcessoNegado: (cause) =>
                  Effect.fail(errors.SEM_PERMISSAO({ cause })),
                PedidoNaoEncontrado: (cause) =>
                  Effect.fail(errors.NAO_ENCONTRADO({ cause })),
                PedidoJaAtendido: (cause) =>
                  Effect.fail(errors.CONFLITO({ cause })),
                FalhaRemocaoTitular: (cause) =>
                  Effect.fail(errors.FALHA_REMOCAO_TITULAR({ cause })),
              }),
            ),
          ),
        ),
    ),
    listarPedidosTitular: rotas.listarPedidosTitular.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          executar(
            listarPedidosTitular(context, input).pipe(
              Effect.catchTag("AcessoNegado", (cause) =>
                Effect.fail(errors.SEM_PERMISSAO({ cause })),
              ),
            ),
          ),
        ),
    ),
    lerAuditoria: rotas.lerAuditoria.handler(({ context, input, errors }) =>
      Effect.runPromise(
        executar(
          lerAuditoria(context, input.empresaId, empresaExiste).pipe(
            Effect.mapError((cause) => {
              if (cause instanceof AcessoNegado)
                return errors.SEM_PERMISSAO({ cause });
              if (cause instanceof EscopoAuditoriaNaoEncontrado)
                return errors.NAO_ENCONTRADO({ cause });
              if (Cause.isTimeoutError(cause))
                return errors.AUDITORIA_PRAZO_EXCEDIDO({ cause });
              return errors.AUDITORIA_INDISPONIVEL({ cause });
            }),
          ),
        ),
      ),
    ),
    contagensMascaramento: rotas.contagensMascaramento.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          executar(
            lerContagensMascaramento(
              context,
              input.empresaId,
              empresaExiste,
            ).pipe(
              Effect.mapError((cause) => {
                if (cause instanceof AcessoNegado)
                  return errors.SEM_PERMISSAO({ cause });
                if (cause instanceof EscopoAuditoriaNaoEncontrado)
                  return errors.NAO_ENCONTRADO({ cause });
                return errors.MASCARAMENTOS_INDISPONIVEIS({ cause });
              }),
            ),
          ),
        ),
    ),
    explicarItem: rotas.explicarItem.handler(({ input }) =>
      descreverOrigemVisivel(input),
    ),
    minhaPrivacidade: rotas.minhaPrivacidade.handler(({ context }) =>
      Effect.runPromise(executar(lerMinhaPrivacidade(context))),
    ),
    meusPedidos: rotas.meusPedidos.handler(({ context, input }) =>
      Effect.runPromise(executar(lerMeusPedidos(context, input))),
    ),
  };
};
