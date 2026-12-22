import { Effect } from "effect";

import { criarLeituraNomeCertificadoNaTentativa } from "../../modulos/identidade/leitura-nome-servico";
import { criarConsumidorPresenca } from "../../modulos/progresso/consumidor";
import { FalhaProgresso } from "../../modulos/progresso/portas";
import { criarAplicarPresenca } from "../../modulos/progresso/presenca";
import { criarClientesServicoDaTentativa } from "../rotas/clientes-servico";
import type { ConsumidorEvento } from "./consumidor";

export const criarConsumidorProgresso = (
  resolver: Parameters<typeof criarClientesServicoDaTentativa>[1],
  auditar: Parameters<typeof criarClientesServicoDaTentativa>[2],
): ConsumidorEvento => ({
  nome: "progresso",
  consumir: (tx, evento, executarComoServico) =>
    criarConsumidorPresenca((transacao, presenca) =>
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
          const vinculo = yield* Effect.tryPromise((signal) =>
            clientes.vinculo(undefined, { signal }),
          ).pipe(
            Effect.timeout("5 seconds"),
            Effect.mapError(
              (causa) => new FalhaProgresso({ tipo: "interno", causa }),
            ),
          );
          if (vinculo.situacao === "ausente") {
            return yield* new FalhaProgresso({
              tipo: "nao_encontrado",
              causa: new Error("Titular da presença sem vínculo ativo"),
            });
          }
          const publicacao = yield* Effect.tryPromise((signal) =>
            clientes.conteudo.presenca(undefined, { signal }),
          ).pipe(
            Effect.timeout("5 seconds"),
            Effect.mapError(
              (causa) => new FalhaProgresso({ tipo: "interno", causa }),
            ),
          );
          const auditarLeitura = (
            recurso:
              | "progresso.dadosDaPresenca"
              | "identidade.nomeParaCertificado",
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
          yield* auditarLeitura("progresso.dadosDaPresenca");
          const aplicar = criarAplicarPresenca({
            verificarVinculo: () => Effect.succeed(true),
            curso: () => Effect.succeed(publicacao.curso),
            jornada: () => Effect.succeed(publicacao.jornada),
            nome: () =>
              Effect.gen(function* () {
                yield* auditarLeitura("identidade.nomeParaCertificado");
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
    )(tx, evento),
});
