import {
  eventoDominioSchema,
  type ErroEventoInvalido,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type UsuarioId,
} from "@mind/contrato";
import * as Drizzle from "@alchemy.run/drizzle/Postgres";
import { Context, Data, Effect, Option, Ref } from "effect";
import {
  isSqlError,
  type LockTimeoutError,
  type SqlError,
} from "effect/sql/SqlError";
import * as Redacted from "effect/Redacted";
import { and, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";

import {
  publicarEventosPosCommit,
  FalhaPreparacaoPublicacao,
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

export class DisputaPreparacaoPublicacao extends Data.TaggedError(
  "DisputaPreparacaoPublicacao",
)<{
  readonly eventoId: EventoDominioId;
  readonly estado:
    "ausente" | "aceita" | "falhou" | "prazo" | "sem_inicio" | "em_curso";
  readonly expiraEm: string | null;
}> {}

export class TentativaPublicacaoEmCurso extends Data.TaggedError(
  "TentativaPublicacaoEmCurso",
)<{ readonly eventoId: EventoDominioId; readonly expiraEm: string }> {}

export class DisputaTentativaPublicacao extends Data.TaggedError(
  "DisputaTentativaPublicacao",
)<{ readonly eventoId: EventoDominioId; readonly expiraEm: string | null }> {}

export class EventoSaidaInvalido extends Data.TaggedError(
  "EventoSaidaInvalido",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: ErroEventoInvalido;
}> {}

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
  readonly consumirRecebimento: <A, E, R>(
    evento: EventoDominio,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco, R>;
  readonly reentregarRecebimento: (
    evento: EventoDominio,
  ) => Effect.Effect<
    ReadonlyArray<
      | TentativaPublicacaoEmCurso
      | DisputaTentativaPublicacao
      | EventoSaidaInvalido
    >,
    ErroBanco
  >;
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

  get consumirRecebimento() {
    return this.#operacoes.consumirRecebimento;
  }

  get reentregarRecebimento() {
    return this.#operacoes.reentregarRecebimento;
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
  readonly executarComDesfechos: <A, E, R>(
    contexto: ContextoExecucaoBanco,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<
    {
      readonly valor: A;
      readonly publicacoes: Effect.Success<
        ReturnType<typeof publicarEventosPosCommit>
      >;
    },
    E | ErroBanco | FalhaTransacaoAmbiente,
    R
  >;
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
      recebimentoOrigemId: EventoDominioId | null,
    ): Effect.Effect<ResultadoNivel<A>, E | ErroBanco, R> =>
      Effect.gen(function* () {
        const global = "escopo" in contexto;
        const empresa = global ? "" : contexto.empresaId;
        const escopo = global ? contexto.escopo : "empresa";
        yield* aplicarContexto(tx, escopo, empresa, contexto.usuarioId);

        const eventos = yield* Ref.make<ReadonlyArray<FatoParaPublicacao>>([]);

        const criarFato = (
          evento: EventoDominio,
          tentativaPublicacaoId: string,
        ) => {
          const empresaOrigem = global ? null : contexto.empresaId;
          return new FatoParaPublicacao(evento, (eventoId) => ({
            preparar: (expiraEm) =>
              db
                .transaction((preparacaoTx) =>
                  Effect.gen(function* () {
                    yield* limitarBloqueio(preparacaoTx);
                    yield* aplicarContexto(preparacaoTx, escopo, empresa, null);
                    const atualizados = yield* preparacaoTx
                      .update(eventosSaida)
                      .set({ tentativaPublicacaoExpiraEm: expiraEm })
                      .where(
                        and(
                          eq(eventosSaida.id, eventoId),
                          empresaOrigem === null
                            ? isNull(eventosSaida.empresaId)
                            : eq(eventosSaida.empresaId, empresaOrigem),
                          eq(
                            eventosSaida.tentativaPublicacaoId,
                            tentativaPublicacaoId,
                          ),
                          isNull(eventosSaida.desfechoPublicacao),
                          isNull(eventosSaida.tentativaPublicacaoExpiraEm),
                        ),
                      )
                      .returning({ id: eventosSaida.id });
                    if (atualizados.length !== 1) {
                      const [atual] = yield* preparacaoTx
                        .select({
                          desfecho: eventosSaida.desfechoPublicacao,
                          expiraEm: eventosSaida.tentativaPublicacaoExpiraEm,
                        })
                        .from(eventosSaida)
                        .where(
                          and(
                            eq(eventosSaida.id, eventoId),
                            empresaOrigem === null
                              ? isNull(eventosSaida.empresaId)
                              : eq(eventosSaida.empresaId, empresaOrigem),
                          ),
                        );
                      if (atual === undefined) {
                        return yield* new DisputaPreparacaoPublicacao({
                          eventoId,
                          estado: "ausente",
                          expiraEm: null,
                        });
                      }
                      if (atual.desfecho === "aceita") {
                        return "aceita" as const;
                      }
                      const estado =
                        atual.desfecho === null
                          ? atual.expiraEm === null
                            ? "sem_inicio"
                            : "em_curso"
                          : atual.desfecho;
                      return yield* new DisputaPreparacaoPublicacao({
                        eventoId,
                        estado,
                        expiraEm: atual.expiraEm,
                      });
                    }
                    return "preparada" as const;
                  }),
                )
                .pipe(
                  Effect.mapError(
                    (causa) => new FalhaPreparacaoPublicacao({ causa }),
                  ),
                ),
            registrarDesfecho: (desfecho) =>
              db
                .transaction((registroTx) =>
                  Effect.gen(function* () {
                    yield* limitarBloqueio(registroTx);
                    yield* aplicarContexto(registroTx, escopo, empresa, null);
                    const atualizados = yield* registroTx
                      .update(eventosSaida)
                      .set({ desfechoPublicacao: desfecho })
                      .where(
                        and(
                          eq(eventosSaida.id, eventoId),
                          empresaOrigem === null
                            ? isNull(eventosSaida.empresaId)
                            : eq(eventosSaida.empresaId, empresaOrigem),
                          eq(
                            eventosSaida.tentativaPublicacaoId,
                            tentativaPublicacaoId,
                          ),
                          isNull(eventosSaida.desfechoPublicacao),
                          isNotNull(eventosSaida.tentativaPublicacaoExpiraEm),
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
        };

        const transacao = new TransacaoContextualizada(contexto, {
          consultas: tx,
          registrarEvento: (evento) =>
            Effect.gen(function* () {
              const tentativaPublicacaoId = crypto.randomUUID();
              const tentativaPublicacaoCriadaEm = new Date().toISOString();
              const fato = criarFato(evento, tentativaPublicacaoId);
              const persistido = fato.evento;
              yield* tx.insert(eventosSaida).values({
                id: persistido.id,
                tipo: persistido.tipo,
                versao: persistido.versao,
                empresaId: persistido.empresa,
                ocorridoEm: persistido.ocorridoEm,
                payload: persistido.payload,
                recebimentoOrigemId,
                tentativaPublicacaoId,
                tentativaPublicacaoCriadaEm,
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
                  executarNivel(
                    txFilho,
                    contexto,
                    corpoFilho,
                    recebimentoOrigemId,
                  ),
                )
                .pipe(Effect.mapError(classificarErroBanco));
              yield* Ref.update(eventos, (atuais) => [
                ...atuais,
                ...filho.eventos,
              ]);
              return filho.valor;
            }),
          consumirRecebimento: (evento, corpoFilho) =>
            Effect.gen(function* () {
              const filho = yield* tx
                .transaction((txFilho) =>
                  executarNivel(txFilho, contexto, corpoFilho, evento.id),
                )
                .pipe(Effect.mapError(classificarErroBanco));
              yield* Ref.update(eventos, (atuais) => [
                ...atuais,
                ...filho.eventos,
              ]);
              return filho.valor;
            }),
          reentregarRecebimento: (origem) =>
            Effect.gen(function* () {
              const registros = yield* tx
                .select()
                .from(eventosSaida)
                .where(eq(eventosSaida.recebimentoOrigemId, origem.id));
              const resultados = yield* Effect.forEach(registros, (registro) =>
                Effect.gen(function* () {
                  if (registro.desfechoPublicacao === "aceita") return [];
                  const agora = new Date().toISOString();
                  if (
                    registro.desfechoPublicacao === null &&
                    registro.tentativaPublicacaoExpiraEm !== null &&
                    new Date(registro.tentativaPublicacaoExpiraEm).getTime() >
                      new Date(agora).getTime()
                  ) {
                    return [
                      new TentativaPublicacaoEmCurso({
                        eventoId: registro.id,
                        expiraEm: registro.tentativaPublicacaoExpiraEm,
                      }),
                    ];
                  }
                  const decodificado = eventoDominioSchema.safeParse({
                    id: registro.id,
                    tipo: registro.tipo,
                    versao: registro.versao,
                    empresa: registro.empresaId,
                    ocorridoEm: new Date(registro.ocorridoEm).toISOString(),
                    payload: registro.payload,
                  });
                  if (!decodificado.success) {
                    return [
                      new EventoSaidaInvalido({
                        eventoId: registro.id,
                        causa: decodificado.error,
                      }),
                    ];
                  }
                  if (
                    registro.desfechoPublicacao === null &&
                    registro.tentativaPublicacaoExpiraEm === null
                  ) {
                    const fato = criarFato(
                      decodificado.data,
                      registro.tentativaPublicacaoId,
                    );
                    yield* Ref.update(eventos, (atuais) => [...atuais, fato]);
                    return [];
                  }
                  const tentativaPublicacaoId = crypto.randomUUID();
                  const tentativaPublicacaoCriadaEm = new Date().toISOString();
                  const atualizados = yield* tx
                    .update(eventosSaida)
                    .set({
                      tentativaPublicacaoId,
                      tentativaPublicacaoCriadaEm,
                      tentativaPublicacaoExpiraEm: null,
                      desfechoPublicacao: null,
                    })
                    .where(
                      and(
                        eq(eventosSaida.id, registro.id),
                        eq(eventosSaida.recebimentoOrigemId, origem.id),
                        eq(
                          eventosSaida.tentativaPublicacaoId,
                          registro.tentativaPublicacaoId,
                        ),
                        or(
                          eq(eventosSaida.desfechoPublicacao, "falhou"),
                          eq(eventosSaida.desfechoPublicacao, "prazo"),
                          and(
                            isNull(eventosSaida.desfechoPublicacao),
                            lte(
                              eventosSaida.tentativaPublicacaoExpiraEm,
                              agora,
                            ),
                          ),
                        ),
                      ),
                    )
                    .returning({ id: eventosSaida.id });
                  if (atualizados.length !== 1) {
                    const [atual] = yield* tx
                      .select({
                        desfecho: eventosSaida.desfechoPublicacao,
                        expiraEm: eventosSaida.tentativaPublicacaoExpiraEm,
                      })
                      .from(eventosSaida)
                      .where(
                        and(
                          eq(eventosSaida.id, registro.id),
                          eq(eventosSaida.recebimentoOrigemId, origem.id),
                        ),
                      );
                    if (atual !== undefined && atual.desfecho === "aceita") {
                      return [];
                    }
                    return [
                      new DisputaTentativaPublicacao({
                        eventoId: registro.id,
                        expiraEm:
                          atual !== undefined && atual.desfecho === null
                            ? atual.expiraEm
                            : null,
                      }),
                    ];
                  }
                  const fato = criarFato(
                    decodificado.data,
                    tentativaPublicacaoId,
                  );
                  yield* Ref.update(eventos, (atuais) => [...atuais, fato]);
                  return [];
                }),
              );
              return resultados.flat();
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
                  return yield* executarNivel(
                    tx,
                    contextoTransacao,
                    corpo,
                    null,
                  );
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
          return { valor: resultado.valor, publicacoes };
        });

    const executarComDesfechos = criarExecutor("padrao");
    const executar = <A, E, R>(
      contexto: ContextoExecucaoBanco,
      corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
    ) =>
      executarComDesfechos(contexto, corpo).pipe(
        Effect.map((resultado) => resultado.valor),
      );
    const executarSerializable = criarExecutor("serializable");
    return {
      executar,
      executarComDesfechos,
      serializable: new BancoSerializable((contexto, corpo) =>
        executarSerializable(contexto, corpo).pipe(
          Effect.map((resultado) => resultado.valor),
        ),
      ),
    } satisfies BancoComContexto;
  });
