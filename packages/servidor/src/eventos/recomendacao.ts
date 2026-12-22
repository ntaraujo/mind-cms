import { Effect } from "effect";

import {
  consumirRecomendacaoPorAluno,
  type FatoRecomendacao,
} from "../../modulos/recomendacao/consumidor";
import { FatoColetivoRecomendacaoNaoImplementado } from "../../modulos/recomendacao/erros";
import { excluirTitularRecomendacao } from "../../modulos/recomendacao/exclusao";
import { criarClientesServicoDaTentativa } from "../rotas/clientes-servico";
import { projetarFontesRecomendacao, type EventoDominio } from "@mind/contrato";
import type { ConsumidorEvento } from "./consumidor";

type FatoConsumidoRecomendacao =
  | FatoRecomendacao
  | Extract<
      EventoDominio,
      { tipo: "usuario.removido" | "privacidade.exclusao_solicitada" }
    >;

const tiposConsumidos = {
  "usuario.removido": true,
  "privacidade.exclusao_solicitada": true,
  "matricula.criada": true,
  "aula.concluida": true,
  "curso.concluido": true,
  "trilha.concluida": true,
  "sinal.recebido": true,
  "evento.agendado": true,
  "configuracao.alterada": true,
} satisfies Record<FatoConsumidoRecomendacao["tipo"], true>;

const ehFatoConsumido = (
  evento: EventoDominio,
): evento is FatoConsumidoRecomendacao =>
  Object.hasOwn(tiposConsumidos, evento.tipo);

export const ehFatoIndividualRecomendacao = (evento: EventoDominio) =>
  ehFatoConsumido(evento) &&
  evento.tipo !== "evento.agendado" &&
  evento.tipo !== "configuracao.alterada" &&
  evento.tipo !== "usuario.removido" &&
  evento.tipo !== "privacidade.exclusao_solicitada";

export const criarConsumidorRecomendacao = (
  resolver: Parameters<typeof criarClientesServicoDaTentativa>[1],
  auditar: Parameters<typeof criarClientesServicoDaTentativa>[2],
): ConsumidorEvento => ({
  nome: "recomendacao",
  consumir: (tx, evento, executarComoServico) => {
    if (!ehFatoConsumido(evento)) return Effect.void;
    switch (evento.tipo) {
      case "evento.agendado":
      case "configuracao.alterada":
        return Effect.fail(
          new FatoColetivoRecomendacaoNaoImplementado({
            eventoId: evento.id,
            tipo: evento.tipo,
          }),
        );
      case "usuario.removido":
      case "privacidade.exclusao_solicitada":
      case "matricula.criada":
      case "aula.concluida":
      case "curso.concluido":
      case "trilha.concluida":
      case "sinal.recebido":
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
                usuarioId: evento.payload.usuarioId,
              },
              {
                auditarLeitura: Effect.gen(function* () {
                  yield* Effect.tryPromise((signal) =>
                    clientes.auditoria(
                      {
                        acao: "leitura_sensivel",
                        recurso: "recomendacao.dadosDoAluno",
                      },
                      { signal },
                    ),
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
