import {
  obrigacoesDoEvento,
  type FatoDoConsumidor,
  type FatoAssinadoPorTopico,
  type TopicosDoConsumidor,
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
  type AtorServico,
  type ContextoInicialServico,
  type ContextoServico,
  type EventoDominio,
  type EventoDominioId,
} from "@mind/contrato";
import { Data, Effect, Redacted, Result } from "effect";
import { eq } from "drizzle-orm";

import type { FalhaCargaTutor } from "../../modulos/tutor/indexador";
import { IndexacaoEmCurso, type criarConsumidorIndexacaoTutor } from "./tutor";
import { eventosSaida, type ConsumidorRecebimento } from "../banco/schema";
import {
  DisputaPreparacaoPublicacao,
  DisputaTentativaPublicacao,
  ServicoBanco,
  TentativaPublicacaoEmCurso,
  type ContextoExecucaoBanco,
  type EventoSaidaInvalido,
  type TransacaoComContexto,
} from "../banco/servico";
import { PrazoPreparacaoPublicacao, type DesfechoEvento } from "./publicador";
import { selecionarConsumidores } from "./despachante";
import { arbitrarRecebimento } from "./arbitragem";
import { prepararProvaVinculo } from "./prova-vinculo";

export class EventoInvalido extends Data.TaggedError("EventoInvalido")<{
  readonly causa: ErroEventoInvalido;
}> {}

export class FatoNaoConfirmado extends Data.TaggedError("FatoNaoConfirmado")<{
  readonly eventoId: EventoDominioId;
}> {}

export class ExclusaoNaoConfirmada extends Data.TaggedError(
  "ExclusaoNaoConfirmada",
)<{
  readonly eventoId: EventoDominioId;
  readonly consumidor: ConsumidorRecebimento;
  readonly motivo: "esgotada" | "recibo_divergente";
}> {}

export class IdentidadeFatoDivergente extends Data.TaggedError(
  "IdentidadeFatoDivergente",
)<{
  readonly eventoId: EventoDominioId;
}> {}

export class FalhaRecebimento<Causa> extends Data.TaggedError(
  "FalhaRecebimento",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Causa;
}> {}

export class FalhaAposCommit<Causa> extends Data.TaggedError(
  "FalhaAposCommit",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Causa;
}> {}

export class FalhaLoteRecebimentos<Falha> extends Data.TaggedError(
  "FalhaLoteRecebimentos",
)<{
  readonly falhas: ReadonlyArray<Falha>;
  readonly adiarAte: ReturnType<typeof prazoDaPreparacaoFalha>;
}> {}

export class FalhaPublicacoesRecebimento extends Data.TaggedError(
  "FalhaPublicacoesRecebimento",
)<{
  readonly publicacoes: ReadonlyArray<DesfechoEvento>;
}> {}

export class FalhaReentrega extends Data.TaggedError("FalhaReentrega")<{
  readonly eventoId: EventoDominioId;
  readonly causas: ReadonlyArray<
    | TentativaPublicacaoEmCurso
    | DisputaTentativaPublicacao
    | EventoSaidaInvalido
  >;
}> {}

const usuarioSistema = usuarioIdSchema.parse("sistema");

export const primeiraReentrega = (
  prazos: readonly ReturnType<typeof prazoDaPreparacaoFalha>[],
) => {
  let primeiro: ReturnType<typeof prazoDaPreparacaoFalha> = {
    origem: "sem_prazo",
    expiraEm: null,
  };
  for (const prazo of prazos) {
    if (prazo.origem === "sem_prazo") return prazo;
    if (
      primeiro.origem === "sem_prazo" ||
      Date.parse(prazo.expiraEm) < Date.parse(primeiro.expiraEm)
    )
      primeiro = prazo;
  }
  return primeiro;
};

export const prazoDaPreparacaoFalha = (
  publicacao: Extract<DesfechoEvento, { estado: "preparacao_falhou" }>,
) => {
  const causa = publicacao.causa.causa;
  if (
    Result.isSuccess(publicacao.registro) ||
    causa instanceof PrazoPreparacaoPublicacao
  )
    return { origem: "sem_prazo" as const, expiraEm: null };
  if (causa instanceof DisputaPreparacaoPublicacao) {
    if (causa.estado === "em_curso" && causa.expiraEm !== null)
      return { origem: "observado" as const, expiraEm: causa.expiraEm };
    return { origem: "sem_prazo" as const, expiraEm: null };
  }
  return {
    origem: "provisorio" as const,
    expiraEm: publicacao.expiraEmProposto,
  };
};

export const prazoDaPublicacaoFalha = (publicacao: DesfechoEvento) => {
  if (publicacao.estado === "ja_aceita")
    return { origem: "sem_prazo" as const, expiraEm: null };
  if (publicacao.estado !== "preparacao_falhou")
    return Result.isFailure(publicacao.registro)
      ? { origem: "observado" as const, expiraEm: publicacao.expiraEm }
      : { origem: "sem_prazo" as const, expiraEm: null };
  return prazoDaPreparacaoFalha(publicacao);
};

const congelarFato = (valor: object) => {
  for (const campo of Object.values(valor)) {
    if (typeof campo === "object" && campo !== null) congelarFato(campo);
  }
  Object.freeze(valor);
};

const emissor = Symbol("recebimento confirmado");

class TentativaServico {
  readonly #capacidade = Object.freeze({});
  readonly contexto: ContextoInicialServico = Object.freeze({
    capacidadeServico: this.#capacidade,
  });
  readonly transacaoDaCapacidade: (
    capacidade: object,
  ) => TransacaoComContexto | null;
  readonly autenticar: (capacidade: object) => ContextoServico | null;
  readonly provaVinculo: (
    capacidade: object,
  ) => Redacted.Redacted<string> | null;

  // Só este arquivo tem um valor do tipo `typeof emissor` (o símbolo não é
  // exportado): o tipo do primeiro parâmetro já impede construir fora daqui.
  constructor(
    _origem: typeof emissor,
    servico: AtorServico,
    fato: EventoDominio,
    obterTransacao: () => TransacaoComContexto | null,
    prova: Redacted.Redacted<string> | null,
  ) {
    this.transacaoDaCapacidade = (apresentada) =>
      apresentada === this.#capacidade ? obterTransacao() : null;
    this.autenticar = (apresentada) =>
      this.transacaoDaCapacidade(apresentada) === null
        ? null
        : { servico, fato };
    this.provaVinculo = (apresentada) =>
      this.transacaoDaCapacidade(apresentada) === null ? null : prova;
    Object.freeze(this);
  }

  static emitida(tentativa: TentativaServico) {
    return #capacidade in tentativa;
  }
}

export const tentativaEmitida = TentativaServico.emitida;

export type ExecutarComoServico = <A, E, R>(
  servico: AtorServico,
  executar: (autorizacao: TentativaServico) => Effect.Effect<A, E, R>,
) => Effect.Effect<A, E, R>;

export type ResultadoSecundarioConsumidor = {
  readonly tipo: "falha_transcricao_tutor";
  readonly falha: Redacted.Redacted<FalhaCargaTutor>;
};

export type ResultadoSecundarioConfirmado = {
  readonly eventoId: EventoDominioId;
  readonly consumidor: "tutor";
  readonly resultado: ResultadoSecundarioConsumidor;
};

type Resultado<N extends ConsumidorRecebimento> = N extends "tutor"
  ? void | ResultadoSecundarioConsumidor
  : void;

export type ConsumidorEvento<N extends ConsumidorRecebimento> = {
  readonly nome: N;
  readonly consumir: (
    transacao: TransacaoComContexto,
    evento: FatoDoConsumidor<"worker", N>,
    executarComoServico: ExecutarComoServico,
  ) => Effect.Effect<Resultado<N>, Error>;
};

type ConsumidorDireto = Exclude<ConsumidorRecebimento, "tutor">;

type OperacoesWorker<T extends keyof FatoAssinadoPorTopico> = {
  readonly [K in T]: (
    transacao: TransacaoComContexto,
    evento: FatoAssinadoPorTopico[K],
    executarComoServico: ExecutarComoServico,
  ) => Effect.Effect<void, Error>;
};

const selecionarWorker = <
  N extends ConsumidorDireto,
  T extends keyof FatoAssinadoPorTopico,
>(
  nome: N,
  operacoes: OperacoesWorker<T>,
) => {
  const assina = (
    evento: EventoDominio,
  ): evento is FatoAssinadoPorTopico[T] & { tipo: T } =>
    obrigacoesDoEvento(evento).some((assinante) => assinante === nome);
  return (evento: EventoDominio) => {
    if (!assina(evento)) return null;
    return Object.freeze({
      nome,
      consumir: (tx: TransacaoComContexto, executar: ExecutarComoServico) =>
        operacoes[evento.tipo](tx, evento, executar),
    });
  };
};

export const assinarWorker = <N extends ConsumidorDireto>(
  nome: N,
  operacoes: OperacoesWorker<TopicosDoConsumidor<"worker", N>>,
) => {
  Object.freeze(operacoes);
  return Object.freeze({
    nome,
    selecionar: selecionarWorker<N, TopicosDoConsumidor<"worker", N>>(
      nome,
      operacoes,
    ),
  });
};

type ConsumidorTutor = ReturnType<typeof criarConsumidorIndexacaoTutor>;

export const assinarTutor = (operacoes: {
  readonly [T in TopicosDoConsumidor<"worker", "tutor">]: ConsumidorTutor;
}) => {
  Object.freeze(operacoes);
  const assina = (
    evento: EventoDominio,
  ): evento is FatoDoConsumidor<"worker", "tutor"> =>
    obrigacoesDoEvento(evento).some((nome) => nome === "tutor");
  return Object.freeze({
    nome: "tutor" as const,
    selecionar: (evento: EventoDominio) => {
      if (!assina(evento)) return null;
      return Object.freeze({
        nome: "tutor" as const,
        evento,
        consumidor: operacoes[evento.tipo],
      });
    },
  });
};

export type ConsumidoresWorker = {
  readonly [N in ConsumidorDireto]: ReturnType<typeof assinarWorker<N>>;
} & {
  readonly tutor: ReturnType<typeof assinarTutor>;
};

export const registrarRecebimentos = (
  corpos: ReadonlyArray<unknown>,
  consumidores: ConsumidoresWorker,
  despertar: (
    evento: Extract<EventoDominio, { tipo: "notificacao.enviada" }>,
  ) => Effect.Effect<void, Error>,
  publicarIntegracoes: (evento: EventoDominio) => Effect.Effect<void, Error>,
  conexaoDispatcher: Redacted.Redacted<string>,
) =>
  Effect.suspend(() => {
    const secundarios: ResultadoSecundarioConfirmado[] = [];
    const esgotadas: ExclusaoNaoConfirmada[] = [];
    return Effect.gen(function* () {
      const banco = yield* ServicoBanco;
      const resultados = yield* Effect.forEach(corpos, (corpo) =>
        Effect.gen(function* () {
          const resultado = eventoDominioSchema.safeParse(corpo);
          if (!resultado.success) {
            return yield* Effect.fail(
              new EventoInvalido({ causa: resultado.error }),
            );
          }
          const envelope = resultado.data;
          const contexto: ContextoExecucaoBanco =
            envelope.empresa === null
              ? { escopo: "configuracao-global", usuarioId: usuarioSistema }
              : { empresaId: envelope.empresa, usuarioId: usuarioSistema };
          const evento = yield* banco
            .executar(contexto, (transacao) =>
              Effect.gen(function* () {
                const [registro] = yield* transacao.consultas
                  .select()
                  .from(eventosSaida)
                  .where(eq(eventosSaida.id, envelope.id));
                if (registro === undefined) {
                  return yield* new FatoNaoConfirmado({
                    eventoId: envelope.id,
                  });
                }
                const fato = eventoDominioSchema.safeParse({
                  id: registro.id,
                  tipo: registro.tipo,
                  versao: registro.versao,
                  empresa: registro.empresaId,
                  ocorridoEm: new Date(registro.ocorridoEm).toISOString(),
                  payload: registro.payload,
                });
                if (!fato.success) {
                  return yield* new EventoInvalido({ causa: fato.error });
                }
                const evento = fato.data;
                congelarFato(evento);
                if (
                  evento.id !== envelope.id ||
                  evento.tipo !== envelope.tipo ||
                  evento.versao !== envelope.versao ||
                  evento.empresa !== envelope.empresa
                ) {
                  return yield* new IdentidadeFatoDivergente({
                    eventoId: envelope.id,
                  });
                }
                return evento;
              }),
            )
            .pipe(
              Effect.mapError(
                (causa) =>
                  new FalhaRecebimento({ eventoId: envelope.id, causa }),
              ),
            );
          const assinantes = selecionarConsumidores(consumidores, evento);
          const exclusao =
            evento.tipo === "usuario.removido" ||
            evento.tipo === "privacidade.exclusao_solicitada";
          const { resultadosConsumidores, aviso } = yield* Effect.all(
            {
              aviso: Effect.suspend(() =>
                evento.tipo === "notificacao.enviada"
                  ? despertar(evento)
                  : Effect.void,
              ).pipe(
                Effect.mapError(
                  (causa) =>
                    new FalhaAposCommit({ eventoId: evento.id, causa }),
                ),
                Effect.result,
                Effect.catchCause((causa) =>
                  Effect.succeed(
                    Result.fail(
                      new FalhaAposCommit({ eventoId: evento.id, causa }),
                    ),
                  ),
                ),
              ),
              resultadosConsumidores: Effect.forEach(
                assinantes,
                (assinante) =>
                  Effect.gen(function* () {
                    const { nome } = assinante;
                    const contextoConsumo =
                      (evento.tipo === "privacidade.exclusao_solicitada" &&
                        (nome === "tutor" ||
                          nome === "progresso" ||
                          nome === "bemEstar")) ||
                      (evento.tipo === "usuario.removido" &&
                        nome === "bemEstar") ||
                      (nome === "notificacoes" &&
                        (evento.tipo === "prioridade.definida" ||
                          evento.tipo === "inscricao.confirmada" ||
                          evento.tipo === "aula.concluida"))
                        ? {
                            empresaId: evento.empresa,
                            usuarioId: evento.payload.usuarioId,
                          }
                        : contexto;
                    let tentativaAtiva = true;
                    const vincularServico =
                      (
                        tx: TransacaoComContexto,
                        prova: Redacted.Redacted<string> | null,
                      ): ExecutarComoServico =>
                      (servico, executar) =>
                        Effect.suspend(() => {
                          let ativa = true;
                          const tentativa = new TentativaServico(
                            emissor,
                            servico,
                            evento,
                            () =>
                              tentativaAtiva && ativa && nome === servico
                                ? tx.autorizacao.autenticar(
                                    tx.autorizacao.capacidade,
                                  )
                                : null,
                            prova,
                          );
                          return Effect.suspend(() => executar(tentativa)).pipe(
                            Effect.ensuring(
                              Effect.sync(() => {
                                ativa = false;
                              }),
                            ),
                          );
                        });
                    const executor =
                      nome === "progresso" ||
                      nome === "recomendacao" ||
                      nome === "notificacoes"
                        ? banco.serializable
                        : banco;
                    const resultadoBanco = yield* Effect.gen(function* () {
                      const prova = yield* prepararProvaVinculo(
                        conexaoDispatcher,
                        evento,
                        nome,
                      );
                      const consumir =
                        assinante.nome === "tutor"
                          ? yield* assinante.consumidor
                              .prepararConsumo(
                                banco,
                                contextoConsumo,
                                assinante.evento,
                                (tx) => vincularServico(tx, null),
                              )
                              .pipe(
                                Effect.map(
                                  (confirmar) =>
                                    (
                                      tx: TransacaoComContexto,
                                      executar: ExecutarComoServico,
                                    ) =>
                                      confirmar(tx, assinante.evento, executar),
                                ),
                              )
                          : assinante.consumir;
                      return yield* executor.executarComDesfechos(
                        contextoConsumo,
                        (transacao) =>
                          Effect.gen(function* () {
                            const decisao = yield* arbitrarRecebimento(
                              transacao,
                              evento,
                              nome,
                              {
                                destino: "confirmada",
                                resumo: prova === null ? null : prova.resumo,
                              },
                            );
                            if (decisao === "esgotada") return null;
                            const novo =
                              decisao === "venceu" &&
                              (yield* transacao.registrarRecebimento(
                                evento,
                                nome,
                              ));
                            if (novo) {
                              const secundario =
                                yield* transacao.consumirRecebimento(
                                  evento,
                                  nome,
                                  (transacaoOrigem) => {
                                    const aplicar = Effect.gen(function* () {
                                      return yield* consumir(
                                        transacaoOrigem,
                                        vincularServico(
                                          transacaoOrigem,
                                          prova === null ? null : prova.segredo,
                                        ),
                                      );
                                    });
                                    return exclusao
                                      ? aplicar.pipe(
                                          Effect.timeout("30 seconds"),
                                        )
                                      : aplicar;
                                  },
                                );
                              return { secundario, reentregas: [] };
                            }
                            if (
                              exclusao &&
                              (decisao === "venceu" ||
                                !(yield* transacao.recebimentoConfirmado(
                                  evento,
                                  nome,
                                )))
                            )
                              return yield* new ExclusaoNaoConfirmada({
                                eventoId: evento.id,
                                consumidor: nome,
                                motivo: "recibo_divergente",
                              });
                            return {
                              secundario: undefined,
                              reentregas:
                                yield* transacao.reentregarRecebimento(
                                  evento,
                                  nome,
                                ),
                            };
                          }),
                      );
                    }).pipe(
                      Effect.ensuring(
                        Effect.sync(() => {
                          tentativaAtiva = false;
                        }),
                      ),
                      Effect.mapError((causa) => {
                        const falha = new FalhaRecebimento({
                          eventoId: evento.id,
                          causa: { consumidor: nome, erro: causa },
                        });
                        return causa instanceof IndexacaoEmCurso
                          ? new FalhaLoteRecebimentos({
                              falhas: [falha],
                              adiarAte: {
                                origem: "observado",
                                expiraEm: causa.expiraEm,
                              },
                            })
                          : falha;
                      }),
                    );
                    if (resultadoBanco.valor === null) {
                      if (exclusao)
                        esgotadas.push(
                          new ExclusaoNaoConfirmada({
                            eventoId: evento.id,
                            consumidor: nome,
                            motivo: "esgotada",
                          }),
                        );
                      return;
                    }
                    const { secundario, reentregas: causas } =
                      resultadoBanco.valor;
                    if (secundario !== undefined) {
                      secundarios.push({
                        eventoId: evento.id,
                        consumidor: "tutor",
                        resultado: secundario,
                      });
                    }
                    const apos = yield* Effect.suspend(() =>
                      nome === "integracoes"
                        ? publicarIntegracoes(evento)
                        : Effect.void,
                    ).pipe(
                      Effect.mapError(
                        (causa) =>
                          new FalhaAposCommit({ eventoId: evento.id, causa }),
                      ),
                      Effect.result,
                    );
                    const falhasAposCommit = Result.isFailure(apos)
                      ? [apos.failure]
                      : [];
                    const publicacoesFalhas = resultadoBanco.publicacoes.filter(
                      (publicacao) =>
                        publicacao.estado !== "ja_aceita" &&
                        (publicacao.estado !== "publicado" ||
                          Result.isFailure(publicacao.publicacao) ||
                          Result.isFailure(publicacao.registro)),
                    );
                    const falhasReentrega =
                      causas.length > 0
                        ? [
                            new FalhaReentrega({
                              eventoId: evento.id,
                              causas,
                            }),
                          ]
                        : [];
                    const falhasPublicacoes =
                      publicacoesFalhas.length > 0
                        ? [
                            new FalhaPublicacoesRecebimento({
                              publicacoes: publicacoesFalhas,
                            }),
                          ]
                        : [];
                    const prazosRecebimento = causas.map((causa) =>
                      (causa instanceof TentativaPublicacaoEmCurso ||
                        causa instanceof DisputaTentativaPublicacao) &&
                      causa.expiraEm !== null
                        ? {
                            origem: "observado" as const,
                            expiraEm: causa.expiraEm,
                          }
                        : { origem: "sem_prazo" as const, expiraEm: null },
                    );
                    const adiarAte = primeiraReentrega([
                      ...falhasAposCommit.map(() => ({
                        origem: "sem_prazo" as const,
                        expiraEm: null,
                      })),
                      ...prazosRecebimento,
                      ...publicacoesFalhas.map(prazoDaPublicacaoFalha),
                    ]);
                    if (
                      falhasReentrega.length > 0 ||
                      falhasPublicacoes.length > 0
                    ) {
                      return yield* new FalhaLoteRecebimentos({
                        falhas: [
                          ...falhasAposCommit,
                          ...falhasReentrega,
                          ...falhasPublicacoes,
                        ],
                        adiarAte,
                      });
                    }
                    if (Result.isFailure(apos)) return yield* apos.failure;
                  }).pipe(
                    Effect.result,
                    Effect.catchCause((causa) =>
                      Effect.succeed(
                        Result.fail(
                          new FalhaRecebimento({
                            eventoId: evento.id,
                            causa: { consumidor: assinante.nome, erro: causa },
                          }),
                        ),
                      ),
                    ),
                  ),
                { concurrency: "unbounded" },
              ),
            },
            { concurrency: "unbounded" },
          );
          const falhasConsumidores = [
            ...resultadosConsumidores.flatMap((resultado) =>
              resultado._tag === "Failure" ? [resultado.failure] : [],
            ),
            ...(aviso._tag === "Failure" ? [aviso.failure] : []),
          ];
          if (falhasConsumidores.length > 0) {
            const adiarAte = primeiraReentrega(
              falhasConsumidores.map((falha) =>
                falha instanceof FalhaLoteRecebimentos
                  ? falha.adiarAte
                  : { origem: "sem_prazo" as const, expiraEm: null },
              ),
            );
            return yield* new FalhaLoteRecebimentos({
              falhas: falhasConsumidores,
              adiarAte,
            });
          }
        }).pipe(Effect.result),
      );
      const falhas = resultados.flatMap((resultado) =>
        Result.isFailure(resultado) ? [resultado.failure] : [],
      );
      if (falhas.length > 0) {
        const adiarAte = primeiraReentrega(
          falhas.map((falha) =>
            falha instanceof FalhaLoteRecebimentos
              ? falha.adiarAte
              : { origem: "sem_prazo" as const, expiraEm: null },
          ),
        );
        return yield* new FalhaLoteRecebimentos({ falhas, adiarAte });
      }
    }).pipe(
      Effect.result,
      Effect.map((resultado) => ({ resultado, secundarios, esgotadas })),
    );
  });
