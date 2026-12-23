import {
  eventoDominioSchema,
  type AcaoDeDominio,
  type AgendamentoDuravel,
  type ConversaTutorId,
  type ReferenciaCoordenacao,
  type ErroEventoInvalido,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type UsuarioId,
} from "@mind/contrato";
import * as Drizzle from "@alchemy.run/drizzle/Postgres";
import { Context, Data, Effect, Option, Ref, Scope } from "effect";
import {
  isSqlError,
  type LockTimeoutError,
  type SqlError,
} from "effect/sql/SqlError";
import * as Redacted from "effect/Redacted";
import { and, eq, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";

import { criarLeituraPublicaSelo } from "../../modulos/progresso/selo";
import {
  confirmarCoordenacao,
  contextoCoordenacao,
  coordenarPublicacao,
  FalhaCoordenacao,
  obrigacoesDaSaida,
  type Despertador,
} from "../agendamentos/coordenacao";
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
  coordenacoes,
  obrigacoesEvento,
  eventosSaida,
  type ConsumidorRecebimento,
} from "./schema";

type ErroBancoOriginal = EffectDrizzleQueryError | SqlError;

export class FalhaBloqueioBanco extends Data.TaggedError("FalhaBloqueioBanco")<{
  readonly causa: ErroBancoOriginal;
  readonly motivo: LockTimeoutError;
}> {}

export type ErroBanco =
  ErroBancoOriginal | FalhaBloqueioBanco | FalhaCoordenacao;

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
  readonly registrarAgendamento: (
    registro: AgendamentoDuravel<AcaoDeDominio>,
  ) => Effect.Effect<string, ErroBanco>;
  readonly cancelarAgendamento: (
    geracao: string,
  ) => Effect.Effect<void, ErroBanco>;
  readonly cancelarRetencao: (
    conversaId: ConversaTutorId,
  ) => Effect.Effect<boolean, ErroBanco>;
  readonly coordenarEntregas: (
    evento: EventoDominio,
  ) => Effect.Effect<void, ErroBanco>;
  readonly admitirEntregas: (
    eventoId: EventoDominioId,
  ) => Effect.Effect<boolean, ErroBanco>;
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
  readonly recebimentoPendente: (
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
  get recebimentoPendente() {
    return this.#operacoes.recebimentoPendente;
  }
  get registrarAgendamento() {
    return this.#operacoes.registrarAgendamento;
  }
  get cancelarAgendamento() {
    return this.#operacoes.cancelarAgendamento;
  }
  get cancelarRetencao() {
    return this.#operacoes.cancelarRetencao;
  }
  get coordenarEntregas() {
    return this.#operacoes.coordenarEntregas;
  }
  get admitirEntregas() {
    return this.#operacoes.admitirEntregas;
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

/**
 * O pool de conexões do banco, aberto e fechado pelo escopo de quem chama.
 * Abrir uma conexão (TCP, autenticação e início de sessão) é a parte mais
 * cara do acesso ao banco em CPU: quem faz várias transações no mesmo
 * atendimento abre o pool uma vez e monta sobre ele quantos serviços quiser.
 */
export const abrirConexoesBanco = (url: string) =>
  Drizzle.Postgres(Effect.succeed(Redacted.make(url)), {
    client: { prepare: false },
  });

/** A marca da transação aberta por um serviço de banco montado. */
interface TransacaoDoServico {
  readonly _: unique symbol;
}

let servicosMontados = 0;

export const criarServicoBanco = (
  url: string,
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
  armar: Despertador,
) =>
  Effect.flatMap(abrirConexoesBanco(url), (db) =>
    montarServicoBanco(db, null, publicador, receber, armar),
  );

/**
 * O serviço de banco sobre um pool já aberto. Cada serviço montado se
 * comporta como se tivesse o próprio pool: a transação de um serviço nunca
 * vira savepoint da transação de outro (cada uma toma a própria conexão), e
 * só a transação aberta pelo próprio serviço conta como transação ambiente.
 *
 * O pool é aberto por escopo. Com `escopoDoPool`, toda transação dos
 * serviços montados toma conexão do pool desse escopo (o da requisição, por
 * exemplo), e o corpo da transação continua no escopo de quem a pediu. Sem
 * ele, o pool é o do escopo de quem pede a transação, como em
 * `criarServicoBanco`.
 */
export const montarServicoBanco = (
  db: BancoPg,
  escopoDoPool: Scope.Scope | null,
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
  armar: Despertador,
) =>
  Effect.sync(() => {
    const transacaoDoServico = Context.Service<TransacaoDoServico, true>(
      `@mind/servidor/banco/transacao/${servicosMontados++}`,
    );
    const foraDeOutraTransacao = <A, E, R>(efeito: Effect.Effect<A, E, R>) =>
      Effect.withFiber((fiber) => {
        const semOutraTransacao = Context.omit(db.$client.transactionService)(
          fiber.context,
        );
        return Effect.provideContext(
          efeito,
          escopoDoPool === null
            ? semOutraTransacao
            : Context.add(semOutraTransacao, Scope.Scope, escopoDoPool),
        );
      });
    const noEscopoDe =
      (chamador: Context.Context<never>) =>
      <A, E, R>(efeito: Effect.Effect<A, E, R>) =>
        Effect.withFiber((fiber) => {
          const escopo = Context.getOption(chamador, Scope.Scope);
          return Effect.provideContext(
            efeito,
            Option.isSome(escopo)
              ? Context.add(fiber.context, Scope.Scope, escopo.value)
              : Context.omit(Scope.Scope)(fiber.context),
          );
        });

    type ResultadoNivel<A> = {
      readonly valor: A;
      readonly eventos: ReadonlyArray<FatoParaPublicacao>;
    };

    /**
     * O contexto de RLS da transação. No primeiro nível, o mesmo comando
     * limita a espera por bloqueio: uma ida ao banco a menos por transação.
     */
    const aplicarContexto = (
      tx: TransacaoPg,
      escopo: string,
      empresa: string,
      usuarioId: UsuarioId | null,
      nivel: "primeiro" | "aninhado",
    ) =>
      tx.execute(
        nivel === "primeiro"
          ? sql`select set_config('lock_timeout', '5000', true), set_config('app.escopo', ${escopo}, true), set_config('app.empresa_id', ${empresa}, true), set_config('app.usuario_id', coalesce(${usuarioId}::text, ''), true)`
          : sql`select set_config('app.escopo', ${escopo}, true), set_config('app.empresa_id', ${empresa}, true), set_config('app.usuario_id', coalesce(${usuarioId}::text, ''), true)`,
      );

    /**
     * Tentativas cuja preparação já entrou na transação do fato: o prazo do
     * envio é o mesmo do alarme, gravado antes do commit. Uma transação a
     * menos por evento na publicação logo após o commit.
     */
    const preparadasNoCommit = new Map<string, string>();

    const vincularFato =
      (contexto: ContextoExecucaoBanco) =>
      (evento: EventoDominio, tentativaPublicacaoId: string) => {
        const global = "escopo" in contexto;
        const empresa = global ? "" : contexto.empresaId;
        const escopo = global ? contexto.escopo : "empresa";
        const empresaOrigem = global ? null : contexto.empresaId;
        return new FatoParaPublicacao(evento, (eventoId) => ({
          tentativaPublicacaoId,
          preparar: (expiraEm) => {
            const preparadaEm = preparadasNoCommit.get(tentativaPublicacaoId);
            preparadasNoCommit.delete(tentativaPublicacaoId);
            if (preparadaEm === expiraEm) {
              return Effect.succeed("preparada" as const);
            }
            return foraDeOutraTransacao(
              db
                .transaction((preparacaoTx) =>
                  Effect.gen(function* () {
                    yield* aplicarContexto(
                      preparacaoTx,
                      escopo,
                      empresa,
                      null,
                      "primeiro",
                    );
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
                          preparadaEm === undefined
                            ? isNull(eventosSaida.tentativaPublicacaoExpiraEm)
                            : eq(
                                eventosSaida.tentativaPublicacaoExpiraEm,
                                preparadaEm,
                              ),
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
            );
          },
          registrarDesfecho: ({ etapa, desfecho }) =>
            foraDeOutraTransacao(
              db
                .transaction((registroTx) =>
                  Effect.gen(function* () {
                    yield* aplicarContexto(
                      registroTx,
                      escopo,
                      empresa,
                      null,
                      "primeiro",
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
                          eq(
                            eventosSaida.tentativaPublicacaoId,
                            tentativaPublicacaoId,
                          ),
                          isNull(eventosSaida.desfechoPublicacao),
                          etapa === "preparacao"
                            ? isNull(eventosSaida.tentativaPublicacaoExpiraEm)
                            : isNotNull(
                                eventosSaida.tentativaPublicacaoExpiraEm,
                              ),
                        ),
                      )
                      .returning({ id: eventosSaida.id });
                    if (atualizados.length !== 1) {
                      return yield* new EventoSaidaNaoAtualizado();
                    }
                    yield* registroTx
                      .update(coordenacoes)
                      .set({
                        estado: desfecho === "aceita" ? "concluida" : desfecho,
                      })
                      .where(eq(coordenacoes.geracao, tentativaPublicacaoId));
                  }),
                )
                .pipe(
                  Effect.mapError(
                    (causa) => new FalhaRegistroDesfecho({ causa }),
                  ),
                ),
            ),
        }));
      };

    const executarNivel = <A, E, R>(
      tx: TransacaoPg,
      contexto: ContextoExecucaoBanco,
      corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
      recebimentoOrigem: {
        readonly eventoId: EventoDominioId;
        readonly consumidor: ConsumidorRecebimento;
      } | null,
      nivel: "primeiro" | "aninhado",
    ): Effect.Effect<ResultadoNivel<A>, E | ErroBanco, R> =>
      Effect.gen(function* () {
        const global = "escopo" in contexto;
        const empresa = global ? "" : contexto.empresaId;
        const escopo = global ? contexto.escopo : "empresa";
        yield* aplicarContexto(tx, escopo, empresa, contexto.usuarioId, nivel);
        const criarFato = vincularFato(contexto);
        const eventos = yield* Ref.make<ReadonlyArray<FatoParaPublicacao>>([]);
        const noNivelAtual = vincularNivel(yield* Effect.context<never>());
        const registrarAgendamento: OperacoesTransacao["registrarAgendamento"] =
          ({ acao, executarEm }) =>
            Effect.gen(function* () {
              const referencia = {
                geracao: crypto.randomUUID(),
                empresaId: acao.empresaId,
                tipo: acao.tipo,
              };
              yield* tx.insert(coordenacoes).values({
                ...referencia,
                executarEm,
                limiteEm: new Date(
                  Math.max(Date.now(), Date.parse(executarEm)) + 300_000,
                ).toISOString(),
                acao,
                estado: "armada",
                conversaId:
                  acao.tipo === "tutor.expirar" ? acao.conversaId : null,
                usuarioId: acao.usuarioId,
              });
              yield* armar({
                executarEm,
                acao: { tipo: "executar", referencia },
              });
              return referencia.geracao;
            });
        const cancelar = (filtro: ReturnType<typeof eq>) =>
          tx
            .update(coordenacoes)
            .set({
              estado: "cancelada",
              acao: null,
              conversaId: null,
              usuarioId: null,
            })
            .where(
              and(
                eq(coordenacoes.estado, "armada"),
                isNotNull(coordenacoes.acao),
                filtro,
              ),
            )
            .pipe(Effect.asVoid);
        let ativa = true;
        const capacidade = {};
        const transacao: TransacaoContextualizada =
          new TransacaoContextualizada(
            contexto,
            {
              consultas: tx,
              noNivelAtual,
              registrarAgendamento,
              cancelarAgendamento: (geracao) =>
                cancelar(eq(coordenacoes.geracao, geracao)),
              cancelarRetencao: (conversaId) =>
                contexto.usuarioId === null
                  ? Effect.fail(
                      new FalhaCoordenacao({
                        causa: new Error("Cancelamento exige titular"),
                      }),
                    )
                  : tx
                      .update(coordenacoes)
                      .set({
                        estado: "cancelada",
                        acao: null,
                        conversaId: null,
                        usuarioId: null,
                      })
                      .where(
                        and(
                          eq(coordenacoes.estado, "armada"),
                          eq(coordenacoes.conversaId, conversaId),
                          eq(coordenacoes.usuarioId, contexto.usuarioId),
                        ),
                      )
                      .returning({ geracao: coordenacoes.geracao })
                      .pipe(
                        Effect.map((canceladas) => canceladas.length === 1),
                      ),
              admitirEntregas: (eventoId) =>
                Effect.gen(function* () {
                  const [plano] = yield* tx
                    .select({ limiteEm: coordenacoes.limiteEm })
                    .from(coordenacoes)
                    .where(
                      and(
                        eq(coordenacoes.tipo, "webhooks"),
                        eq(coordenacoes.eventoId, eventoId),
                        eq(coordenacoes.estado, "armada"),
                      ),
                    )
                    .for("share");
                  return (
                    plano !== undefined &&
                    Date.now() < Date.parse(plano.limiteEm) - 30_000
                  );
                }),
              coordenarEntregas: (evento) =>
                Effect.gen(function* () {
                  const referencia = {
                    geracao: crypto.randomUUID(),
                    empresaId: evento.empresa,
                    tipo: "webhooks" as const,
                  };
                  const executarEm = new Date(
                    Date.now() + 20_000,
                  ).toISOString();
                  yield* tx.insert(coordenacoes).values({
                    ...referencia,
                    executarEm,
                    limiteEm: new Date(
                      Date.parse(executarEm) + 55_000,
                    ).toISOString(),
                    eventoId: evento.id,
                    estado: "armada",
                  });
                  yield* armar({
                    executarEm,
                    acao: { tipo: "webhooks", referencia, eventoId: evento.id },
                  });
                }),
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
                  const obrigacoes = obrigacoesDaSaida(persistido);
                  if (obrigacoes.length > 0)
                    yield* tx.insert(obrigacoesEvento).values(obrigacoes);
                  if (
                    persistido.tipo === "privacidade.marcador_expurgo_agendado"
                  ) {
                    const { usuarioId, removidoEm, expurgarEm } =
                      persistido.payload;
                    yield* registrarAgendamento({
                      executarEm: expurgarEm,
                      acao: {
                        tipo: "privacidade.expurgar_marcador",
                        empresaId: persistido.empresa,
                        usuarioId,
                        removidoEm,
                      },
                    });
                  }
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
              recebimentoPendente: (evento, consumidor) =>
                tx
                  .select({ id: obrigacoesEvento.eventoId })
                  .from(obrigacoesEvento)
                  .where(
                    and(
                      eq(obrigacoesEvento.eventoId, evento.id),
                      eq(obrigacoesEvento.consumidor, consumidor),
                      eq(obrigacoesEvento.estado, "pendente"),
                    ),
                  )
                  .for("update")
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
                        "aninhado",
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
                      executarNivel(
                        txFilho,
                        contexto,
                        corpoFilho,
                        { eventoId: evento.id, consumidor },
                        "aninhado",
                      ),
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
                          const [plano] = yield* tx
                            .select({ limiteEm: coordenacoes.limiteEm })
                            .from(coordenacoes)
                            .where(
                              eq(
                                coordenacoes.geracao,
                                registro.tentativaPublicacaoId,
                              ),
                            );
                          if (plano === undefined)
                            return yield* new FalhaCoordenacao({
                              causa: new EventoSaidaNaoAtualizado(),
                            });
                          if (Date.parse(plano.limiteEm) > Date.parse(agora))
                            return [
                              new TentativaPublicacaoEmCurso({
                                eventoId: registro.id,
                                expiraEm: plano.limiteEm,
                              }),
                            ];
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
                                  isNull(
                                    eventosSaida.tentativaPublicacaoExpiraEm,
                                  ),
                                ),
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
                        if (registro.desfechoPublicacao === null)
                          yield* tx
                            .update(coordenacoes)
                            .set({ estado: "prazo" })
                            .where(
                              and(
                                eq(
                                  coordenacoes.geracao,
                                  registro.tentativaPublicacaoId,
                                ),
                                eq(coordenacoes.estado, "armada"),
                              ),
                            );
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
        Effect.withFiber((chamador) => {
          const noEscopoDoChamador = noEscopoDe(chamador.context);
          return foraDeOutraTransacao(
            Effect.gen(function* () {
              const ambiente = yield* Effect.serviceOption(transacaoDoServico);
              if (Option.isSome(ambiente)) {
                return yield* new FalhaTransacaoAmbiente();
              }
              const contextoTransacao = Object.freeze({ ...contexto });
              const resultado = yield* db
                .transaction(
                  (tx) =>
                    Effect.gen(function* () {
                      const resultado = yield* executarNivel(
                        tx,
                        contextoTransacao,
                        (transacao) => noEscopoDoChamador(corpo(transacao)),
                        null,
                        "primeiro",
                      );
                      if (resultado.eventos.length === 0) {
                        return { ...resultado, despertarEm: null };
                      }
                      const plano = coordenarPublicacao(resultado.eventos);
                      yield* tx.insert(coordenacoes).values(plano.registros);
                      const preparados = yield* tx
                        .update(eventosSaida)
                        .set({
                          tentativaPublicacaoExpiraEm: plano.alarme.executarEm,
                        })
                        .where(
                          and(
                            inArray(
                              eventosSaida.tentativaPublicacaoId,
                              resultado.eventos.map(
                                (fato) => fato.tentativaPublicacaoId,
                              ),
                            ),
                            isNull(eventosSaida.desfechoPublicacao),
                            isNull(eventosSaida.tentativaPublicacaoExpiraEm),
                          ),
                        )
                        .returning({ id: eventosSaida.id });
                      if (preparados.length !== resultado.eventos.length) {
                        return yield* new FalhaCoordenacao({
                          causa: new EventoSaidaNaoAtualizado(),
                        });
                      }
                      yield* armar(plano.alarme);
                      return {
                        ...resultado,
                        despertarEm: plano.alarme.executarEm,
                      };
                    }).pipe(Effect.provideService(transacaoDoServico, true)),
                  isolamento === "serializable"
                    ? { isolationLevel: "serializable" }
                    : undefined,
                )
                .pipe(Effect.mapError(classificarErroBanco));
              if (resultado.despertarEm === null) {
                return { valor: resultado.valor, publicacoes: [] };
              }
              for (const fato of resultado.eventos) {
                preparadasNoCommit.set(
                  fato.tentativaPublicacaoId,
                  resultado.despertarEm,
                );
              }
              const publicacoes = yield* publicarEventosPosCommit(
                publicador,
                resultado.eventos,
                Date.parse(resultado.despertarEm),
              );
              for (const publicacao of publicacoes) receber(publicacao);
              return { valor: resultado.valor, publicacoes };
            }),
          );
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
    const seloDireto = criarLeituraPublicaSelo(db);
    const leituraSelo = {
      lerSeloPublico: (
        codigoSelo: Parameters<typeof seloDireto.lerSeloPublico>[0],
      ) => foraDeOutraTransacao(seloDireto.lerSeloPublico(codigoSelo)),
    };
    const banco = {
      executar,
      executarComDesfechos,
      serializable: new BancoSerializable(executarSerializable),
      ...leituraSelo,
    } satisfies BancoComContexto;
    const recuperar = (ref: ReferenciaCoordenacao, executarEm: string) => {
      const contexto = contextoCoordenacao(ref);
      return executar(contexto, (tx) =>
        Effect.gen(function* () {
          const operacao = yield* confirmarCoordenacao(tx, ref, executarEm);
          const geracaoRecuperacao = `${ref.geracao}:recuperacao`;
          if (operacao === null || operacao.eventoId === null) return null;
          const [linha] = yield* tx.consultas
            .select()
            .from(eventosSaida)
            .where(eq(eventosSaida.id, operacao.eventoId));
          if (linha === undefined) return yield* new EventoSaidaNaoAtualizado();
          if (
            linha.tentativaPublicacaoId !== operacao.geracao ||
            linha.desfechoPublicacao !== null
          )
            return null;
          const agora = new Date();
          const admiteEnvio =
            agora.getTime() < Date.parse(operacao.limiteEm) - 30_000;
          if (
            linha.tentativaPublicacaoExpiraEm !== null &&
            agora.getTime() < Date.parse(linha.tentativaPublicacaoExpiraEm)
          )
            return "em_curso" as const;
          const fato = eventoDominioSchema.safeParse({
            id: linha.id,
            tipo: linha.tipo,
            versao: linha.versao,
            empresa: linha.empresaId,
            ocorridoEm: new Date(linha.ocorridoEm).toISOString(),
            payload: linha.payload,
          });
          if (!fato.success)
            return yield* new EventoSaidaInvalido({
              eventoId: linha.id,
              causa: fato.error,
            });
          if (linha.tentativaPublicacaoExpiraEm === null && admiteEnvio)
            return vincularFato(contexto)(fato.data, operacao.geracao);
          const podeRecuperar = operacao.geracao === ref.geracao && admiteEnvio;
          const [ganhou] = yield* tx.consultas
            .update(eventosSaida)
            .set(
              podeRecuperar
                ? {
                    tentativaPublicacaoId: geracaoRecuperacao,
                    tentativaPublicacaoCriadaEm: agora.toISOString(),
                    tentativaPublicacaoExpiraEm: null,
                  }
                : { desfechoPublicacao: "prazo" },
            )
            .where(
              and(
                eq(eventosSaida.id, linha.id),
                eq(eventosSaida.tentativaPublicacaoId, operacao.geracao),
                isNull(eventosSaida.desfechoPublicacao),
                or(
                  isNull(eventosSaida.tentativaPublicacaoExpiraEm),
                  lte(
                    eventosSaida.tentativaPublicacaoExpiraEm,
                    agora.toISOString(),
                  ),
                ),
              ),
            )
            .returning({ id: eventosSaida.id });
          if (ganhou === undefined) return null;
          yield* tx.consultas
            .update(coordenacoes)
            .set({ estado: "prazo" })
            .where(eq(coordenacoes.geracao, operacao.geracao));
          if (!podeRecuperar) return null;
          yield* tx.consultas
            .insert(coordenacoes)
            .values({ ...operacao, geracao: geracaoRecuperacao });
          return vincularFato(contexto)(fato.data, geracaoRecuperacao);
        }),
      );
    };
    return { ...banco, recuperar };
  });
