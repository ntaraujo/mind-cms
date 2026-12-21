import {
  contrato,
  FalhaNegacaoAuditada,
  type ClienteContrato,
  type ContextoInicialServico,
  type ContextoServico,
  type EmpresaId,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { Definidores } from "./contexto";

const alvoVinculo = ({ servico, fato }: ContextoServico) => {
  switch (servico) {
    case "progresso":
      if (fato.tipo === "presenca.registrada") return fato;
      break;
    case "recomendacao":
      switch (fato.tipo) {
        case "matricula.criada":
        case "aula.concluida":
        case "curso.concluido":
        case "trilha.concluida":
        case "sinal.recebido":
          return fato;
      }
      break;
    case "notificacoes":
      if (fato.tipo === "aula.concluida") return fato;
      break;
    case "tutor":
      break;
  }
  return null;
};

export const criarRotaVinculoMock = (
  definidores: Definidores,
  alunoAtivo: (empresaId: EmpresaId, usuarioId: UsuarioId) => boolean,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) =>
  definidores
    .comServico(contrato.identidade.vinculoPorFato)
    .handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const fato = alvoVinculo(context);
          const auditar = criarClienteAuditoria({
            capacidadeServico: context.capacidadeServico,
          });
          if (fato === null) {
            const negacao = errors.SEM_PERMISSAO();
            yield* Effect.tryPromise({
              try: () =>
                auditar({
                  acao: "acesso_negado",
                  recurso: "identidade.vinculoPorFato",
                }),
              catch: (causa) =>
                new ORPCError("INTERNAL_SERVER_ERROR", {
                  cause: new FalhaNegacaoAuditada(
                    negacao,
                    new ORPCError("FALHA_AUDITORIA_LOCAL", { cause: causa }),
                  ),
                }),
            });
            return yield* Effect.fail(negacao);
          }
          // A falha do registro de auditoria (erro do contrato) sobe como está.
          yield* Effect.tryPromise({
            try: () =>
              auditar({
                acao: "leitura_sensivel",
                recurso: "identidade.vinculoPorFato",
              }),
            catch: (causa) => causa,
          });
          if (!alunoAtivo(fato.empresa, fato.payload.usuarioId)) {
            const ausente: { readonly situacao: "ausente" } = {
              situacao: "ausente",
            };
            return ausente;
          }
          return {
            situacao: "ativo",
            empresaId: fato.empresa,
            usuarioId: fato.payload.usuarioId,
          } as const;
        }),
      ),
    );
