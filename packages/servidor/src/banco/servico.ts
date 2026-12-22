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

import { criarLeituraPublicaSelo } from "../../modulos/progresso/selo";
import {
  publicarEventosPosCommit,
  FalhaPreparacaoPublicacao,
  FalhaRegistroDesfecho,
  FatoParaPublicacao,
  type PublicadorEventos,
  type ReceptorDesfecho,
} from "../eventos/publicador";
import {
  eventosRecebidos,
  eventosSaida,
  type ConsumidorRecebimento,
} from "./schema";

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

/**
 * Leitura pública, sem sessão nem empresa: só as políticas de RLS feitas para
 * isso deixam ver alguma linha (como a do selo, pelo código).
 */
export interface ContextoLeituraPublica {
  readonly escopo: "leitura-publica";
  readonly usuarioId: null;
}

export type ContextoExecucaoBanco =
  ContextoBanco | ContextoGlobalConfiguracao | ContextoLeituraPublica;

type BancoPg = Effect.Success<ReturnType<typeof Drizzle.Postgres>>;
type TransacaoPg = Parameters<Parameters<BancoPg["transaction"]>[0]>[0];

const vincularNivel = (contexto: Context.Context<never>) =>
  Effect.provideContext(contexto);

interface OperacoesTransacao {
  readonly noNivelAtual: ReturnType<typeof vincularNivel>;
  readonly consultas: Pick<
    TransacaoPg,
    "select" | "insert" | "update" | "delete" | "execute"
  >;
  readonly registrarEvento: (
    evento: EventoDominio,
  ) => Effect.Effect<void, ErroBanco>;
  readonly recebimentoConfirmado: (
    evento: EventoDominio,
    consumidor: ConsumidorRecebimento,
  ) => Effect.Effect<boolean, ErroBanco>;
  readonly registrarRecebimento: (
    evento: EventoDominio,
    consumidor: ConsumidorRecebimento,
  ) => Effect.Effect<boolean, ErroBanco>;
  readonly transacaoAninhada: <A, E, R>(
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco, R>;
  readonly consumirRecebimento: <A, E, R>(
    evento: EventoDominio,
    consumidor: ConsumidorRecebimento,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco, R>;
  readonly reentregarRecebimento: (
    evento: EventoDominio,
    consumidor: ConsumidorRecebimento,
  ) => Effect.Effect<
    ReadonlyArray<
      | TentativaPublicacaoEmCurso
      | DisputaTentativaPublicacao
      | EventoSaidaInvalido
    >,
    ErroBanco
  >;
}

export interface AutorizacaoTransacao {
  readonly capacidade: object;
  readonly autenticar: (capacidade: object) => TransacaoComContexto | null;
}

class TransacaoContextualizada {
  readonly #contexto: ContextoExecucaoBanco;
  readonly #operacoes: OperacoesTransacao;
  readonly #autorizacao: AutorizacaoTransacao;

  constructor(
    contexto: ContextoExecucaoBanco,
    operacoes: OperacoesTransacao,
    autorizacao: AutorizacaoTransacao,
  ) {
    this.#contexto = contexto;
    this.#operacoes = operacoes;
    this.#autorizacao = autorizacao;
    Object.freeze(this);
  }

  get contexto() {
    return this.#contexto;
  }

  get consultas() {
    return this.#operacoes.consultas;
  }

  get noNivelAtual() {
    return this.#operacoes.noNivelAtual;
  }

  get autorizacao() {
    return this.#autorizacao;
  }

  get registrarEvento() {
    return this.#operacoes.registrarEvento;
  }

  get recebimentoConfirmado() {
    return this.#operacoes.recebimentoConfirmado;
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
  readonly #executar: BancoComContexto["executarComDesfechos"];

  constructor(executar: BancoComContexto["executarComDesfechos"]) {
    this.#executar = executar;
    Object.freeze(this);
  }

  readonly executar = <A, E, R>(
    contexto: ContextoExecucaoBanco,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) =>
    this.#executar(contexto, corpo).pipe(
      Effect.map((resultado) => resultado.valor),
    );

  get executarComDesfechos() {
    return this.#executar;
  }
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
      recebimentoOrigem: {
        readonly eventoId: EventoDominioId;
        readonly consumidor: ConsumidorRecebimento;
      } | null,
    ): Effect.Effect<ResultadoNivel<A>, E | ErroBanco, R> =>
      Effect.gen(function* () {
        const global = "escopo" in contexto;
        const empresa = global ? "" : contexto.empresaId;
        const escopo = global ? contexto.escopo : "empresa";
        yield* aplicarContexto(tx, escopo, empresa, contexto.usuarioId);

        const eventos = yield* Ref.make<ReadonlyArray<FatoParaPublicacao>>([]);
        const noNivelAtual = vincularNivel(yield* Effect.context<never>());

        const criarFato = (
          evento: EventoDominio,
          tentativaPublicacaoId: string,
        ) => {
          const empresaOrigem = global ? null : contexto.empresaId;
          return new FatoParaPublicacao(evento, (eventoId) => ({
            tentativaPublicacaoId,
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
            registrarDesfecho: ({ etapa, desfecho }) =>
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
                          etapa === "preparacao"
                            ? isNull(eventosSaida.tentativaPublicacaoExpiraEm)
                            : isNotNull(eventosSaida.tentativaPublicacaoExpiraEm),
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

        let ativa = true;
        const capacidade = {};
        const transacao: TransacaoContextualizada =
          new TransacaoContextualizada(
            contexto,
            {
              consultas: tx,
              noNivelAtual,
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
                    recebimentoOrigemId:
                      recebimentoOrigem === null
                        ? null
                        : recebimentoOrigem.eventoId,
                    recebimentoOrigemConsumidor:
                      recebimentoOrigem === null
                        ? null
                        : recebimentoOrigem.consumidor,
                    tentativaPublicacaoId,
                    tentativaPublicacaoCriadaEm,
                  });
                  yield* Ref.update(eventos, (atuais) => [...atuais, fato]);
                }),
              recebimentoConfirmado: (evento, consumidor) =>
                tx
                  .select({ id: eventosRecebidos.id })
                  .from(eventosRecebidos)
                  .where(
                    and(
                      eq(eventosRecebidos.id, evento.id),
                      eq(eventosRecebidos.consumidor, consumidor),
                    ),
                  )
                  .pipe(Effect.map((linhas) => linhas.length === 1)),
              registrarRecebimento: (evento, consumidor) =>
                Effect.gen(function* () {
                  const inseridos = yield* tx
                    .insert(eventosRecebidos)
                    .values({
                      id: evento.id,
                      consumidor,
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
                        recebimentoOrigem,
                      ),
                    )
                    .pipe(noNivelAtual, Effect.mapError(classificarErroBanco));
                  yield* Ref.update(eventos, (atuais) => [
                    ...atuais,
                    ...filho.eventos,
                  ]);
                  return filho.valor;
                }),
              consumirRecebimento: (evento, consumidor, corpoFilho) =>
                Effect.gen(function* () {
                  const filho = yield* tx
                    .transaction((txFilho) =>
                      executarNivel(txFilho, contexto, corpoFilho, {
                        eventoId: evento.id,
                        consumidor,
                      }),
                    )
                    .pipe(Effect.mapError(classificarErroBanco));
                  yield* Ref.update(eventos, (atuais) => [
                    ...atuais,
                    ...filho.eventos,
                  ]);
                  return filho.valor;
                }),
              reentregarRecebimento: (origem, consumidor) =>
                Effect.gen(function* () {
                  const registros = yield* tx
                    .select()
                    .from(eventosSaida)
                    .where(
                      and(
                        eq(eventosSaida.recebimentoOrigemId, origem.id),
                        eq(
                          eventosSaida.recebimentoOrigemConsumidor,
                          consumidor,
                        ),
                      ),
                    );
                  const resultados = yield* Effect.forEach(
                    registros,
                    (registro) =>
                      Effect.gen(function* () {
                        if (registro.desfechoPublicacao === "aceita") return [];
                        const agora = new Date().toISOString();
                        if (
                          registro.desfechoPublicacao === null &&
                          registro.tentativaPublicacaoExpiraEm !== null &&
                          new Date(
                            registro.tentativaPublicacaoExpiraEm,
                          ).getTime() > new Date(agora).getTime()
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
                          ocorridoEm: new Date(
                            registro.ocorridoEm,
                          ).toISOString(),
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
                          yield* Ref.update(eventos, (atuais) => [
                            ...atuais,
                            fato,
                          ]);
                          return [];
                        }
                        const tentativaPublicacaoId = crypto.randomUUID();
                        const tentativaPublicacaoCriadaEm =
                          new Date().toISOString();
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
                                eventosSaida.recebimentoOrigemConsumidor,
                                consumidor,
                              ),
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
                              expiraEm:
                                eventosSaida.tentativaPublicacaoExpiraEm,
                            })
                            .from(eventosSaida)
                            .where(
                              and(
                                eq(eventosSaida.id, registro.id),
                                eq(eventosSaida.recebimentoOrigemId, origem.id),
                                eq(
                                  eventosSaida.recebimentoOrigemConsumidor,
                                  consumidor,
                                ),
                              ),
                            );
                          if (
                            atual !== undefined &&
                            atual.desfecho === "aceita"
                          ) {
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
                        yield* Ref.update(eventos, (atuais) => [
                          ...atuais,
                          fato,
                        ]);
                        return [];
                      }),
                  );
                  return resultados.flat();
                }),
            },
            {
              capacidade,
              autenticar: (apresentada) =>
                ativa && apresentada === capacidade ? transacao : null,
            },
          );

        const valor = yield* Effect.suspend(() => corpo(transacao)).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              ativa = false;
            }),
          ),
        );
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
      serializable: new BancoSerializable(executarSerializable),
      ...criarLeituraPublicaSelo(db),
    } satisfies BancoComContexto;
  });
