import { leiturasConsumidor } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import { criarLeituraNomeCertificadoNaTentativa } from "../../modulos/identidade/leitura-nome-servico";
import { criarConsumidorPresenca } from "../../modulos/progresso/consumidor";
import { excluirProgresso } from "../../modulos/progresso/exclusao";
import { FalhaProgresso } from "../../modulos/progresso/portas";
import { criarAplicarPresenca } from "../../modulos/progresso/presenca";
import { criarClientesServicoDaTentativa } from "../rotas/clientes-servico";
import type { ConsumidorEvento } from "./consumidor";

export const criarConsumidorProgresso = (
  resolver: Parameters<typeof criarClientesServicoDaTentativa>[1],
  auditar: Parameters<typeof criarClientesServicoDaTentativa>[2],
): ConsumidorEvento<"progresso"> => ({
  nome: "progresso",
  consumir: (tx, evento, executarComoServico) => {
    if (evento.tipo === "privacidade.exclusao_solicitada")
      return excluirProgresso(tx, evento);
    return criarConsumidorPresenca((transacao, presenca) =>
      executarComoServico("progresso", (autorizacao) =>
        Effect.gen(function* () {
          const verificarTentativa = () =>
            Effect.suspend(() => {
              const capacidade = autorizacao.contexto.capacidadeServico;
              if (capacidade === null) {
                return Effect.fail(
                  new FalhaProgresso({
                    tipo: "sem_permissao",
                    causa: new Error("Tentativa de presença não autenticada"),
                  }),
                );
              }
              const contexto = autorizacao.autenticar(capacidade);
              if (
                contexto === null ||
                contexto.servico !== "progresso" ||
                contexto.fato !== presenca ||
                autorizacao.transacaoDaCapacidade(capacidade) !== transacao
              ) {
                return Effect.fail(
                  new FalhaProgresso({
                    tipo: "sem_permissao",
                    causa: new Error("Tentativa de presença não autenticada"),
                  }),
                );
              }
              return Effect.void;
            });
          yield* verificarTentativa();
          const clientes = criarClientesServicoDaTentativa(
            autorizacao,
            resolver,
            auditar,
          );
          const publicacao = yield* Effect.tryPromise((signal) =>
            clientes.conteudo.presenca(undefined, { signal }),
          ).pipe(
            Effect.timeout("5 seconds"),
            Effect.mapError(
              (causa) =>
                new FalhaProgresso({
                  tipo:
                    causa.cause instanceof ORPCError &&
                    causa.cause.code === "SEM_PERMISSAO"
                      ? "sem_permissao"
                      : "interno",
                  causa,
                }),
            ),
          );
          const auditarLeitura = (
            recurso:
              | typeof leiturasConsumidor.dadosDaPresenca.recurso
              | typeof leiturasConsumidor.nomeParaCertificado.recurso,
          ) =>
            Effect.gen(function* () {
              yield* verificarTentativa();
              yield* Effect.tryPromise((signal) =>
                clientes.auditoria(
                  { acao: "leitura_sensivel", recurso },
                  { signal },
                ),
              ).pipe(
                Effect.timeout("5 seconds"),
                Effect.mapError(
                  (causa) => new FalhaProgresso({ tipo: "interno", causa }),
                ),
              );
              yield* verificarTentativa();
            });
          yield* auditarLeitura(leiturasConsumidor.dadosDaPresenca.recurso);
          const aplicar = criarAplicarPresenca({
            curso: () => Effect.succeed(publicacao.curso),
            jornada: () => Effect.succeed(publicacao.jornada),
            nome: () =>
              Effect.gen(function* () {
                yield* auditarLeitura(
                  leiturasConsumidor.nomeParaCertificado.recurso,
                );
                const resultado = yield* criarLeituraNomeCertificadoNaTentativa(
                  autorizacao,
                )().pipe(
                  Effect.mapError(
                    (causa) => new FalhaProgresso({ tipo: "interno", causa }),
                  ),
                );
                yield* verificarTentativa();
                if (resultado.situacao === "sem_vinculo") {
                  return yield* new FalhaProgresso({
                    tipo: "nao_encontrado",
                    causa: new Error(
                      "Nome do titular da presença indisponível",
                    ),
                  });
                }
                return resultado.nome;
              }),
          });
          return yield* aplicar(transacao, presenca);
        }),
      ),
    )(tx, evento);
  },
});
