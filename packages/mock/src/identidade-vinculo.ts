import {
  marcaAuditoria,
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

import type { Definidores, ResolvedorContextos } from "./contexto";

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
  definidores: Pick<Definidores, "comServico">,
  alunoAtivo: (empresaId: EmpresaId, usuarioId: UsuarioId) => boolean,
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
  autenticar: ResolvedorContextos["servico"],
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
          const negar = () => {
            const negacao = errors.SEM_PERMISSAO();
            return Effect.tryPromise({
              try: () =>
                auditar({
                  acao: "acesso_negado",
                  recurso:
                    contrato.identidade.vinculoPorFato[marcaAuditoria].recurso,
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
          if (fato === null || capacidade === null) return yield* negar();
          // A falha do registro de auditoria (erro do contrato) sobe como está.
          yield* Effect.tryPromise({
            try: () =>
              auditar({
                acao: "leitura_sensivel",
                recurso:
                  contrato.identidade.vinculoPorFato[marcaAuditoria].recurso,
              }),
            catch: (causa) => causa,
          });
          const atual = autenticar(capacidade);
          if (
            atual === null ||
            atual.servico !== context.servico ||
            atual.fato !== fato
          )
            return yield* negar();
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
