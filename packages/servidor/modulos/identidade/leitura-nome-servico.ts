import {
  nomeCertificadoSchema,
  type ContextoServicoCertificado,
} from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import {
  tentativaEmitida,
  type ExecutarComoServico,
} from "../../src/eventos/consumidor";
import { ErroIdentidade } from "./auth";
import { membroIdentidade } from "./schema";

export const criarLeituraNomeCertificadoNaTentativa =
  (autorizacao: Parameters<Parameters<ExecutarComoServico>[1]>[0]) => () =>
    Effect.gen(function* () {
      if (!tentativaEmitida(autorizacao)) {
        return yield* new ErroIdentidade({
          causa: new Error("Tentativa de presença inválida"),
        });
      }
      const capacidade = autorizacao.contexto.capacidadeServico;
      if (capacidade === null) {
        return yield* new ErroIdentidade({
          causa: new Error("Capacidade de presença ausente"),
        });
      }
      const contexto = autorizacao.autenticar(capacidade);
      const transacao = autorizacao.transacaoDaCapacidade(capacidade);
      if (
        contexto === null ||
        contexto.servico !== "progresso" ||
        contexto.fato.tipo !== "presenca.registrada" ||
        transacao === null ||
        !("empresaId" in transacao.contexto) ||
        transacao.contexto.empresaId !== contexto.fato.empresa ||
        transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) !==
          transacao
      ) {
        return yield* new ErroIdentidade({
          causa: new Error("Tentativa de presença não autorizada"),
        });
      }
      const fato = contexto.fato;
      const atuacao: ContextoServicoCertificado = {
        ator: { servico: "eventos-ao-vivo", recebimentoId: fato.id },
        alvo: { empresaId: fato.empresa, usuarioId: fato.payload.usuarioId },
      };
      const verificarTentativa = () =>
        Effect.suspend(() => {
          const atual = autorizacao.autenticar(capacidade);
          if (
            atual === null ||
            atual.servico !== "progresso" ||
            atual.fato !== fato ||
            autorizacao.transacaoDaCapacidade(capacidade) !== transacao ||
            transacao.autorizacao.autenticar(
              transacao.autorizacao.capacidade,
            ) !== transacao
          ) {
            return Effect.fail(
              new ErroIdentidade({
                causa: new Error("Tentativa de presença encerrada"),
              }),
            );
          }
          return Effect.void;
        });
      return yield* transacao
        .transacaoAninhada((tx) =>
          Effect.gen(function* () {
            yield* verificarTentativa();
            const anterior = yield* tx.consultas.execute<{
              escopo: string | null;
              empresa: string | null;
              usuario: string | null;
              credenciais: string | null;
              chave: string | null;
              contextoEmpresa: string | null;
            }>(
              sql`select current_setting('app.escopo', true) as escopo, current_setting('app.empresa_id', true) as empresa, current_setting('app.usuario_id', true) as usuario, current_setting('app.identidade_credenciais', true) as credenciais, current_setting('app.identidade_chave_hash', true) as chave, current_setting('app.identidade_contexto_empresa', true) as "contextoEmpresa"`,
            );
            const [configuracao] = anterior.rows;
            if (configuracao === undefined) {
              return yield* new ErroIdentidade({
                causa: new Error("Contexto de identidade não retornado"),
              });
            }
            const { empresaId, usuarioId } = atuacao.alvo;
            const escopo = `identidade-servico:eventos-ao-vivo:${[...empresaId].length}:${empresaId}:${usuarioId}`;
            yield* tx.consultas.execute(
              sql`select set_config('app.identidade_credenciais', ${""}, true), set_config('app.empresa_id', ${""}, true), set_config('app.usuario_id', ${""}, true), set_config('app.identidade_chave_hash', ${""}, true), set_config('app.escopo', ${escopo}, true), set_config('app.identidade_contexto_empresa', ${""}, true)`,
            );
            yield* verificarTentativa();
            const [linha] = yield* tx.consultas
              .select({ nome: membroIdentidade.nomeCertificado })
              .from(membroIdentidade)
              .where(
                and(
                  eq(membroIdentidade.organizationId, empresaId),
                  eq(membroIdentidade.userId, usuarioId),
                  eq(membroIdentidade.role, "aluno"),
                ),
              );
            const resultado = yield* Effect.try({
              try: () =>
                nomeCertificadoSchema.parse(
                  linha === undefined || linha.nome === null
                    ? { situacao: "sem_vinculo" }
                    : { situacao: "confirmado", nome: linha.nome },
                ),
              catch: (causa) => new ErroIdentidade({ causa }),
            });
            yield* verificarTentativa();
            yield* tx.consultas.execute(
              sql`select set_config('app.identidade_credenciais', ${configuracao.credenciais}, true), set_config('app.empresa_id', ${configuracao.empresa}, true), set_config('app.usuario_id', ${configuracao.usuario}, true), set_config('app.identidade_chave_hash', ${configuracao.chave}, true), set_config('app.escopo', ${configuracao.escopo}, true), set_config('app.identidade_contexto_empresa', ${configuracao.contextoEmpresa}, true)`,
            );
            return resultado;
          }),
        )
        .pipe(
          Effect.mapError((causa) =>
            causa instanceof ErroIdentidade
              ? causa
              : new ErroIdentidade({ causa }),
          ),
        );
    });
