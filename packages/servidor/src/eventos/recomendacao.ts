import { Effect } from "effect";

import {
  consumirRecomendacaoPorAluno,
} from "../../modulos/recomendacao/consumidor";
import { excluirTitularRecomendacao } from "../../modulos/recomendacao/exclusao";
import { criarClientesServicoDaTentativa } from "../rotas/clientes-servico";
import {
  leiturasConsumidor,
  titularDoFato,
  type FatoDoConsumidor,
  projetarFontesRecomendacao,
  type EventoDominio,
} from "@mind/contrato";
import type { ConsumidorEvento } from "./consumidor";

type FatoConsumidoRecomendacao =
  | FatoDoConsumidor<"worker", "recomendacao">
  | Extract<
      EventoDominio,
      { tipo: "usuario.removido" | "privacidade.exclusao_solicitada" }
    >;

export const criarConsumidorRecomendacao = (
  resolver: Parameters<typeof criarClientesServicoDaTentativa>[1],
  auditar: Parameters<typeof criarClientesServicoDaTentativa>[2],
): ConsumidorEvento<"recomendacao"> => ({
  nome: "recomendacao",
  consumir: (tx, evento: FatoConsumidoRecomendacao, executarComoServico) => {
    switch (evento.tipo) {
      case "usuario.removido":
      case "privacidade.exclusao_solicitada":
      case "matricula.criada":
      case "aula.concluida":
      case "curso.concluido":
      case "trilha.concluida":
      case "sinal.recebido":
      case "configuracao.alterada":
        return executarComoServico("recomendacao", (autorizacao) => {
          const clientes = criarClientesServicoDaTentativa(
            autorizacao,
            resolver,
            auditar,
          );
          return Effect.gen(function* () {
            const marcador = yield* Effect.tryPromise((signal) =>
              clientes.privacidade.marcadorRecomendacao(undefined, { signal }),
            ).pipe(Effect.timeout("5 seconds"));
            if (
              evento.tipo === "usuario.removido" ||
              evento.tipo === "privacidade.exclusao_solicitada"
            )
              return yield* excluirTitularRecomendacao(tx, evento);
            if (marcador.situacao === "marcado") return;
            yield* consumirRecomendacaoPorAluno(
              tx,
              evento,
              {
                empresaId: evento.empresa,
                usuarioId: titularDoFato(evento),
              },
              {
                auditarLeitura: Effect.gen(function* () {
                  yield* Effect.tryPromise((signal) =>
                    clientes.auditoria(leiturasConsumidor.dadosDoAluno, {
                      signal,
                    }),
                  ).pipe(Effect.timeout("5 seconds"));
                  const capacidade = autorizacao.contexto.capacidadeServico;
                  if (
                    capacidade === null ||
                    autorizacao.transacaoDaCapacidade(capacidade) !== tx
                  )
                    return yield* Effect.fail(
                      new Error("Tentativa de recomendação encerrada"),
                    );
                }),
                lerFontes: () =>
                  Effect.gen(function* () {
                    const catalogo = yield* Effect.tryPromise((signal) =>
                      clientes.conteudo.catalogo(undefined, { signal }),
                    );
                    const atribuicoes = yield* Effect.tryPromise((signal) =>
                      clientes.configuracao.atribuicoesRecomendacao(undefined, {
                        signal,
                      }),
                    );
                    const matriculas = yield* Effect.tryPromise((signal) =>
                      clientes.progresso.matriculasRecomendacao(undefined, {
                        signal,
                      }),
                    );
                    return projetarFontesRecomendacao(
                      catalogo.jornadas,
                      atribuicoes,
                      matriculas,
                    );
                  }),
              },
            );
          });
        });
    }
    const fatoNaoTratado: never = evento;
    return fatoNaoTratado;
  },
});
