import type { EmpresaId, EventoDominio, UsuarioId } from "@mind/contrato";
import * as Drizzle from "@alchemy.run/drizzle/Postgres";
import { Context, Data, Effect, Option, Ref } from "effect";
import {
  isSqlError,
  type LockTimeoutError,
  type SqlError,
} from "effect/sql/SqlError";
import * as Redacted from "effect/Redacted";
import { and, eq, isNull, sql } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";

import {
  publicarEventosPosCommit,
  FalhaRegistroDesfecho,
  FatoParaPublicacao,
  type PublicadorEventos,
  type ReceptorDesfecho,
} from "../eventos/publicador";
import { eventosRecebidos, eventosSaida } from "./schema";

type ErroBancoOriginal = EffectDrizzleQueryError | SqlError;

export class FalhaBloqueioBanco extends Data.TaggedError("FalhaBloqueioBanco")<{
  readonly causa: ErroBancoOriginal;
  readonly motivo: LockTimeoutError;
}> {}

export type ErroBanco = ErroBancoOriginal | FalhaBloqueioBanco;

export class EventoSaidaNaoAtualizado extends Data.TaggedError(
  "EventoSaidaNaoAtualizado",
)<{}> {}

export class FalhaTransacaoAmbiente extends Data.TaggedError(
  "FalhaTransacaoAmbiente",
)<{}> {}

const classificarErroBanco = <E>(erro: E) => {
  if (erro instanceof EffectDrizzleQueryError) {
    if (
      isSqlError(erro.cause) &&
      erro.cause.reason._tag === "LockTimeoutError"
    ) {
      return new FalhaBloqueioBanco({
        causa: erro,
        motivo: erro.cause.reason,
      });
    }
  } else if (isSqlError(erro) && erro.reason._tag === "LockTimeoutError") {
    return new FalhaBloqueioBanco({ causa: erro, motivo: erro.reason });
  }
  return erro;
};

export interface ContextoBanco {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId | null;
}

export interface ContextoGlobalConfiguracao {
  readonly escopo: "configuracao-global";
  readonly usuarioId: UsuarioId;
}

export type ContextoExecucaoBanco = ContextoBanco | ContextoGlobalConfiguracao;

type BancoPg = Effect.Success<ReturnType<typeof Drizzle.Postgres>>;
type TransacaoPg = Parameters<Parameters<BancoPg["transaction"]>[0]>[0];

interface OperacoesTransacao {
  readonly consultas: Pick<
    TransacaoPg,
    "select" | "insert" | "update" | "delete" | "execute"
  >;
  readonly registrarEvento: (
    evento: EventoDominio,
  ) => Effect.Effect<void, ErroBanco>;
  readonly registrarRecebimento: (
    evento: EventoDominio,
  ) => Effect.Effect<boolean, ErroBanco>;
  readonly transacaoAninhada: <A, E, R>(
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco, R>;
}

class TransacaoContextualizada {
  readonly #contexto: ContextoExecucaoBanco;
  readonly #operacoes: OperacoesTransacao;

  constructor(contexto: ContextoExecucaoBanco, operacoes: OperacoesTransacao) {
    this.#contexto = contexto;
    this.#operacoes = operacoes;
    Object.freeze(this);
  }

  get contexto() {
    return this.#contexto;
  }

  get consultas() {
    return this.#operacoes.consultas;
  }

  get registrarEvento() {
    return this.#operacoes.registrarEvento;
  }

  get registrarRecebimento() {
    return this.#operacoes.registrarRecebimento;
  }

  get transacaoAninhada() {
    return this.#operacoes.transacaoAninhada;
  }
}

export type TransacaoComContexto = TransacaoContextualizada;

class BancoSerializable {
  readonly #executar: BancoComContexto["executar"];

  constructor(executar: BancoComContexto["executar"]) {
    this.#executar = executar;
    Object.freeze(this);
  }

  readonly executar = <A, E, R>(
    contexto: ContextoExecucaoBanco,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => this.#executar(contexto, corpo);
}

export interface BancoComContexto {
  readonly executar: <A, E, R>(
    contexto: ContextoExecucaoBanco,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco | FalhaTransacaoAmbiente, R>;
  readonly serializable: BancoSerializable;
}

export class ServicoBanco extends Context.Service<
  ServicoBanco,
  BancoComContexto
>()("@mind/servidor/banco") {}

export const criarServicoBanco = (
  url: string,
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
) =>
  Effect.gen(function* () {
    const db = yield* Drizzle.Postgres(Effect.succeed(Redacted.make(url)), {
      client: { prepare: false },
    });

    type ResultadoNivel<A> = {
      readonly valor: A;
      readonly eventos: ReadonlyArray<FatoParaPublicacao>;
    };

    const aplicarContexto = (
      tx: TransacaoPg,
      escopo: string,
      empresa: string,
      usuarioId: UsuarioId | null,
    ) =>
      tx.execute(
        sql`select set_config('app.escopo', ${escopo}, true), set_config('app.empresa_id', ${empresa}, true), set_config('app.usuario_id', coalesce(${usuarioId}::text, ''), true)`,
      );

    const limitarBloqueio = (tx: TransacaoPg) =>
      tx.execute(sql`select set_config(${"lock_timeout"}, ${"5000"}, true)`);

    const executarNivel = <A, E, R>(
      tx: TransacaoPg,
      contexto: ContextoExecucaoBanco,
      corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
    ): Effect.Effect<ResultadoNivel<A>, E | ErroBanco, R> =>
      Effect.gen(function* () {
        const global = "escopo" in contexto;
        const empresa = global ? "" : contexto.empresaId;
        const escopo = global ? contexto.escopo : "empresa";
        yield* aplicarContexto(tx, escopo, empresa, contexto.usuarioId);

        const eventos = yield* Ref.make<ReadonlyArray<FatoParaPublicacao>>([]);

        const transacao = new TransacaoContextualizada(contexto, {
          consultas: tx,
          registrarEvento: (evento) =>
            Effect.gen(function* () {
              const empresaOrigem = global ? null : contexto.empresaId;
              const fato = new FatoParaPublicacao(evento, (eventoId) => ({
                registrarDesfecho: (desfecho) =>
                  db
                    .transaction((registroTx) =>
                      Effect.gen(function* () {
                        yield* limitarBloqueio(registroTx);
                        yield* aplicarContexto(
                          registroTx,
                          escopo,
                          empresa,
                          null,
                        );
                        const atualizados = yield* registroTx
                          .update(eventosSaida)
                          .set({ desfechoPublicacao: desfecho })
                          .where(
                            and(
                              eq(eventosSaida.id, eventoId),
                              empresaOrigem === null
                                ? isNull(eventosSaida.empresaId)
                                : eq(eventosSaida.empresaId, empresaOrigem),
                              isNull(eventosSaida.desfechoPublicacao),
                            ),
                          )
                          .returning({ id: eventosSaida.id });
                        if (atualizados.length !== 1) {
                          return yield* new EventoSaidaNaoAtualizado();
                        }
                      }),
                    )
                    .pipe(
                      Effect.mapError(
                        (causa) => new FalhaRegistroDesfecho({ causa }),
                      ),
                    ),
              }));
              const persistido = fato.evento;
              yield* tx.insert(eventosSaida).values({
                id: persistido.id,
                tipo: persistido.tipo,
                versao: persistido.versao,
                empresaId: persistido.empresa,
                ocorridoEm: persistido.ocorridoEm,
                payload: persistido.payload,
              });
              yield* Ref.update(eventos, (atuais) => [...atuais, fato]);
            }),
          registrarRecebimento: (evento) =>
            Effect.gen(function* () {
              const inseridos = yield* tx
                .insert(eventosRecebidos)
                .values({
                  id: evento.id,
                  tipo: evento.tipo,
                  empresaId: evento.empresa,
                })
                .onConflictDoNothing()
                .returning({ id: eventosRecebidos.id });
              return inseridos.length === 1;
            }),
          transacaoAninhada: (corpoFilho) =>
            Effect.gen(function* () {
              const filho = yield* tx
                .transaction((txFilho) =>
                  executarNivel(txFilho, contexto, corpoFilho),
                )
                .pipe(Effect.mapError(classificarErroBanco));
              yield* Ref.update(eventos, (atuais) => [
                ...atuais,
                ...filho.eventos,
              ]);
              return filho.valor;
            }),
        });

        const valor = yield* corpo(transacao);
        const coletados = yield* Ref.get(eventos);
        return { valor, eventos: coletados };
      });

    const criarExecutor =
      (isolamento: "padrao" | "serializable") =>
      <A, E, R>(
        contexto: ContextoExecucaoBanco,
        corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
      ) =>
        Effect.gen(function* () {
          const ambiente = yield* Effect.serviceOption(
            db.$client.transactionService,
          );
          if (Option.isSome(ambiente)) {
            return yield* new FalhaTransacaoAmbiente();
          }
          const contextoTransacao = Object.freeze({ ...contexto });
          const resultado = yield* db
            .transaction(
              (tx) =>
                Effect.gen(function* () {
                  yield* limitarBloqueio(tx);
                  return yield* executarNivel(tx, contextoTransacao, corpo);
                }),
              isolamento === "serializable"
                ? { isolationLevel: "serializable" }
                : undefined,
            )
            .pipe(Effect.mapError(classificarErroBanco));
          const publicacoes = yield* publicarEventosPosCommit(
            publicador,
            resultado.eventos,
          );
          for (const publicacao of publicacoes) receber(publicacao);
          return resultado.valor;
        });

    return {
      executar: criarExecutor("padrao"),
      serializable: new BancoSerializable(criarExecutor("serializable")),
    } satisfies BancoComContexto;
  });
