import {
  marcaAuditoria,
  errosBase,
  vinculoPorFatoContrato,
  FalhaNegacaoAuditada,
  type ClienteContrato,
  type ContextoInicialServico,
  type EmpresaId,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidoresInternos } from "../../src/rotas/contexto";
import type { ErroIdentidade } from "./auth";
import { alvoVinculoPorFato } from "./autorizacao-vinculo";
import { criarLeituraVinculoAtivo } from "./leitura-vinculo-servico";
import { noContrato } from "./rotas";

export const criarRotaVinculoPorFato = (
  definidores: ReturnType<typeof criarDefinidoresInternos>,
  lerVinculoAtivo: (
    capacidade: object,
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
  ) => Effect.Effect<
    boolean,
    ErroIdentidade | ORPCError<"SEM_PERMISSAO", unknown>
  >,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) =>
  definidores
    .comServico(vinculoPorFatoContrato)
    .handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const alvo = alvoVinculoPorFato(context);
          const auditar = criarClienteAuditoria({
            capacidadeServico: context.capacidadeServico,
          });
          const registrarNegacao = (negacao: FalhaNegacaoAuditada["negacao"]) =>
            Effect.tryPromise({
              try: () =>
                auditar({
                  acao: "acesso_negado",
                  recurso: vinculoPorFatoContrato[marcaAuditoria].recurso,
                }),
              catch: (causa) =>
                new ORPCError("INTERNAL_SERVER_ERROR", {
                  cause: new FalhaNegacaoAuditada(
                    negacao,
                    new ORPCError("FALHA_AUDITORIA_LOCAL", { cause: causa }),
                  ),
                }),
            });
          if (
            alvo.situacao === "nao_autorizado" ||
            context.capacidadeServico === null
          ) {
            const negacao = errors.SEM_PERMISSAO();
            yield* registrarNegacao(negacao);
            return yield* Effect.fail(negacao);
          }
          yield* Effect.tryPromise({
            try: () =>
              auditar({
                acao: "leitura_sensivel",
                recurso: vinculoPorFatoContrato[marcaAuditoria].recurso,
              }),
            catch: (causa) => causa,
          });
          const ativo = yield* noContrato(
            lerVinculoAtivo(
              context.capacidadeServico,
              alvo.empresaId,
              alvo.usuarioId,
            ).pipe(
              Effect.tapError((erro) =>
                erro instanceof ORPCError
                  ? registrarNegacao(erro)
                  : Effect.void,
              ),
            ),
          );
          return ativo
            ? {
                situacao: "ativo",
                empresaId: alvo.empresaId,
                usuarioId: alvo.usuarioId,
              }
            : { situacao: "ausente" };
        }),
      ),
    );

export const criarRotaVinculoReal = (
  definidores: ReturnType<typeof criarDefinidoresInternos>,
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  criarClienteAuditoria: Parameters<typeof criarRotaVinculoPorFato>[2],
) =>
  criarRotaVinculoPorFato(
    definidores,
    (capacidade, empresaId, usuarioId) => {
      const transacao = transacaoDaCapacidade(capacidade);
      if (
        transacao === null ||
        !("empresaId" in transacao.contexto) ||
        transacao.contexto.empresaId !== empresaId ||
        transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
          transacao
      ) {
        return Effect.fail(
          new ORPCError("SEM_PERMISSAO", { ...errosBase.SEM_PERMISSAO }),
        );
      }
      return criarLeituraVinculoAtivo(transacao)(empresaId, usuarioId);
    },
    criarClienteAuditoria,
  );
