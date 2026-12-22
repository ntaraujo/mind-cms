import {
  assinaturaDoEvento,
  titularDoFato,
  type FatoDoConsumidor,
  type ConsumidorDoCanal,
  type FatoAssinadoPorTopico,
  type TopicosDoConsumidor,
  eventoDominioIdSchema,
  type Empresa,
  type EmpresaId,
  type EventoConfiguracaoGlobal,
  type EventoDaEmpresa,
  type EventoDominio,
  type FalhaConsumoEventoMock,
  type RecomendacaoCalculada,
  type SinalRecomendacao,
  type UsuarioId,
} from "@mind/contrato";
import { Cause, Data, Deferred, Effect, Exit, Semaphore } from "effect";

import type { ProjecaoProgressoMock } from "./estado";
import type { CheckinMock } from "./bem-estar";
import type { ObservacaoBemEstarMock } from "./bem-estar-agregados";
import type { PresencaMock } from "./eventos-ao-vivo-dados";
import type { HistoricoTutorMock } from "./tutor";
import type { ProjecaoIdentidadeMock } from "./identidade-navegador";
import type { ProjecaoPedidosPrivacidadeMock } from "./privacidade";

/** A exclusão partiu de uma projeção que outra operação já trocou. */
export class ProjecaoExclusaoObsoletaMock extends Data.TaggedError(
  "ProjecaoExclusaoObsoletaMock",
)<{}> {}

/** A capacidade do titular expirou, foi encerrada ou já foi consumida. */
export class CapacidadeTitularInvalidaMock extends Data.TaggedError(
  "CapacidadeTitularInvalidaMock",
)<{
  readonly usuarioId: UsuarioId;
}> {}

/** A tentativa de recomendação foi abortada ou não é a vigente para o fato. */
export class TentativaRecomendacaoRecusadaMock extends Data.TaggedError(
  "TentativaRecomendacaoRecusadaMock",
)<{
  readonly eventoId: EventoDominio["id"];
  readonly motivo: "abortada" | "nao_autorizada";
  readonly cause: unknown;
}> {}

/** Nenhuma entrega foi registrada para o evento pedido. */
export class EventoSemEntregaMock extends Data.TaggedError(
  "EventoSemEntregaMock",
)<{
  readonly eventoId: EventoDominio["id"];
}> {}

class CapacidadeTitularMock {
  readonly #instancia: object;
  readonly #limite: number;
  #ativa = true;
  #consumida = false;

  constructor(
    instancia: object,
    readonly usuarioId: UsuarioId,
    readonly empresaId: EmpresaId,
    limite: number,
  ) {
    this.#instancia = instancia;
    this.#limite = limite;
    Object.freeze(this);
  }

  pertenceA(instancia: object) {
    return (
      this.#instancia === instancia &&
      this.#ativa &&
      !this.#consumida &&
      performance.now() < this.#limite
    );
  }

  encerrar() {
    this.#ativa = false;
  }

  consumir(instancia: object) {
    if (!this.pertenceA(instancia)) return false;
    this.#consumida = true;
    return true;
  }
}

class GateTitularMock {
  readonly #instancia = {};

  static instancia(gate: GateTitularMock) {
    return gate.#instancia;
  }

  static consumir(gate: GateTitularMock, capacidade: object) {
    return (
      capacidade instanceof CapacidadeTitularMock &&
      capacidade.consumir(gate.#instancia)
    );
  }
}

export const criarCoordenacaoTitularMock = () => {
  const gate = new GateTitularMock();
  const instancia = GateTitularMock.instancia(gate);
  const semaforos = new Map<
    UsuarioId,
    ReturnType<typeof Semaphore.makeUnsafe>
  >();

  const iniciarTitular = (usuarioId: UsuarioId, empresaId: EmpresaId) =>
    Effect.gen(function* () {
      const limite = performance.now() + 5_000;
      let semaforo = semaforos.get(usuarioId);
      if (semaforo === undefined) {
        semaforo = Semaphore.makeUnsafe(1);
        semaforos.set(usuarioId, semaforo);
      }
      yield* semaforo.takeScoped(1).pipe(Effect.timeout("5 seconds"));
      const capacidade = new CapacidadeTitularMock(
        instancia,
        usuarioId,
        empresaId,
        limite,
      );
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => capacidade.encerrar()),
      );
      return capacidade;
    });

  const autenticarTitular = (capacidade: object) => {
    if (
      !(capacidade instanceof CapacidadeTitularMock) ||
      !capacidade.pertenceA(instancia)
    )
      return null;
    return { usuarioId: capacidade.usuarioId, empresaId: capacidade.empresaId };
  };

  const consumirTitular = (capacidade: object) =>
    capacidade instanceof CapacidadeTitularMock &&
    capacidade.consumir(instancia);

  return { gate, iniciarTitular, autenticarTitular, consumirTitular };
};

/** Tipo e payload de um evento do catálogo, ainda sem o envelope. */
export type ConteudoEvento = EventoDaEmpresa extends infer E
  ? E extends EventoDaEmpresa
    ? Pick<E, "tipo" | "payload">
    : never
  : never;

/**
 * Consumidor síncrono: entrega durante o despacho. Quem pode falhar devolve
 * o efeito da entrega, com o erro tipado; quem não pode não devolve nada.
 */
type Ouvinte = () => Effect.Effect<void, Error> | undefined;
type OuvinteAssincrono = {
  readonly fato: EventoDominio;
  readonly consumir: (
    signal: AbortSignal,
  ) => Effect.Effect<void, FalhaConsumoEventoMock>;
};

const selecionarSincrono = <T extends keyof FatoAssinadoPorTopico>(
  nome: ConsumidorDoCanal<"sincronas">,
  operacoes: {
    readonly [K in T]: (
      evento: FatoAssinadoPorTopico[K],
    ) => ReturnType<Ouvinte>;
  },
) => {
  const assina = (
    evento: EventoDominio,
  ): evento is FatoAssinadoPorTopico[T] & { tipo: T } =>
    assinaturaDoEvento(evento).sincronas.some(
      (assinante) => assinante === nome,
    );
  return (evento: EventoDominio) =>
    assina(evento)
      ? () => operacoes[evento.tipo](structuredClone(evento))
      : null;
};

const congelar = (objeto: object): undefined => {
  for (const valor of Object.values(objeto)) {
    if (typeof valor === "object" && valor !== null) congelar(valor);
  }
  Object.freeze(objeto);
};

const selecionarAssincrono = <T extends keyof FatoAssinadoPorTopico>(
  nome: ConsumidorDoCanal<"assincronas">,
  operacoes: {
    readonly [K in T]: (
      evento: FatoAssinadoPorTopico[K],
      signal: AbortSignal,
    ) => ReturnType<OuvinteAssincrono["consumir"]>;
  },
) => {
  const assina = (
    evento: EventoDominio,
  ): evento is FatoAssinadoPorTopico[T] & { tipo: T } =>
    assinaturaDoEvento(evento).assincronas.some(
      (assinante) => assinante === nome,
    );
  return (evento: EventoDominio) => {
    if (!assina(evento)) return null;
    const fato = structuredClone(evento);
    congelar(fato);
    return {
      fato,
      consumir: (signal: AbortSignal) => operacoes[fato.tipo](fato, signal),
    };
  };
};

export const assinarSincrono = <N extends ConsumidorDoCanal<"sincronas">>(
  nome: N,
  operacoes: {
    readonly [T in TopicosDoConsumidor<"sincronas", N>]: (
      evento: FatoAssinadoPorTopico[T],
    ) => ReturnType<Ouvinte>;
  },
) => {
  Object.freeze(operacoes);
  return Object.freeze({
    nome,
    selecionar: selecionarSincrono<TopicosDoConsumidor<"sincronas", N>>(
      nome,
      operacoes,
    ),
  });
};

export const assinarAssincrono = <N extends ConsumidorDoCanal<"assincronas">>(
  nome: N,
  operacoes: {
    readonly [T in TopicosDoConsumidor<"assincronas", N>]: (
      evento: FatoAssinadoPorTopico[T],
      signal: AbortSignal,
    ) => ReturnType<OuvinteAssincrono["consumir"]>;
  },
) => {
  Object.freeze(operacoes);
  return Object.freeze({
    nome,
    selecionar: selecionarAssincrono<TopicosDoConsumidor<"assincronas", N>>(
      nome,
      operacoes,
    ),
  });
};

export type ConsumidoresMock = {
  readonly sincronas: {
    readonly [N in ConsumidorDoCanal<"sincronas">]: ReturnType<
      typeof assinarSincrono<N>
    >;
  };
  readonly assincronas: {
    readonly [N in ConsumidorDoCanal<"assincronas">]: ReturnType<
      typeof assinarAssincrono<N>
    >;
  };
};

type EntregaEvento = {
  readonly evento: EventoDominio;
  readonly sincronas: Map<Ouvinte, "pendente" | "entregue" | "falhou">;
  readonly assincronas: Map<
    OuvinteAssincrono,
    "pendente" | "entregue" | "falhou"
  >;
  pendente: boolean;
};

const prazoEntregaMs = 8_000;

type FatoSaidaMock = {
  readonly empresa: EmpresaId;
  readonly agora: Date;
  readonly conteudo: ConteudoEvento;
};

export interface FalhaEntregaMock {
  readonly eventoId: EventoDominio["id"];
  readonly tipo: EventoDominio["tipo"];
  readonly etapa: "consumo" | "despacho" | "registro_da_falha";
  readonly causa:
    Error | Cause.Cause<FalhaConsumoEventoMock | Cause.TimeoutError>;
}

type ResultadoEntregaMock =
  | { readonly estado: "entregue"; readonly evento: EventoDominio }
  | {
      readonly estado: "falha_de_consumidor";
      readonly evento: EventoDominio;
      readonly falhas: readonly FalhaEntregaMock[];
    };

export type ResultadoSaidaMock = {
  readonly evento: EventoDominio;
  /** Termina quando todos os consumidores receberam (ou falharam). */
  readonly conclusao: Effect.Effect<ResultadoEntregaMock>;
};

const prepararPendente = (evento: EventoDominio) => {
  const entrega = Deferred.makeUnsafe<ResultadoEntregaMock>();
  return {
    evento,
    entrega,
    resultado: {
      evento: structuredClone(evento),
      conclusao: Deferred.await(entrega),
    },
  };
};

const criarProjecao = (
  sequencia: number,
  eventos: readonly EventoDominio[],
  pendentes: readonly {
    readonly evento: EventoDominio;
    readonly entrega: Deferred.Deferred<ResultadoEntregaMock>;
  }[],
  historicoTutor: HistoricoTutorMock,
) => ({ sequencia, eventos, pendentes, historicoTutor });

class CelulaExclusaoMock {
  readonly #gate: GateTitularMock;
  #valor: {
    readonly identidade: ProjecaoIdentidadeMock;
    readonly privacidade: ProjecaoPedidosPrivacidadeMock;
  };

  constructor(
    gate: GateTitularMock,
    identidade: ProjecaoIdentidadeMock,
    privacidade: ProjecaoPedidosPrivacidadeMock,
  ) {
    this.#gate = gate;
    this.#valor = { identidade, privacidade };
  }

  get valor() {
    return this.#valor;
  }

  static confirmar(
    celula: CelulaExclusaoMock,
    capacidade: CapacidadeTitularMock,
    anterior: CelulaExclusaoMock["valor"],
    valor: CelulaExclusaoMock["valor"],
  ): Effect.Effect<
    void,
    ProjecaoExclusaoObsoletaMock | CapacidadeTitularInvalidaMock
  > {
    if (celula.#valor !== anterior)
      return Effect.fail(new ProjecaoExclusaoObsoletaMock());
    if (!GateTitularMock.consumir(celula.#gate, capacidade))
      return Effect.fail(
        new CapacidadeTitularInvalidaMock({ usuarioId: capacidade.usuarioId }),
      );
    celula.#valor = valor;
    return Effect.void;
  }
}

class CelulaBemEstarMock {
  #valor: {
    readonly checkins: readonly CheckinMock[];
    readonly observacoes: readonly ObservacaoBemEstarMock[];
  };

  constructor(observacoes: readonly ObservacaoBemEstarMock[]) {
    this.#valor = { checkins: [], observacoes };
  }

  get valor() {
    return this.#valor;
  }

  removerTitular(empresaId: EmpresaId, usuarioId: UsuarioId) {
    this.#valor = {
      checkins: this.#valor.checkins.filter(
        (item) => item.empresaId !== empresaId || item.usuarioId !== usuarioId,
      ),
      observacoes: this.#valor.observacoes.filter(
        (item) => item.empresaId !== empresaId || item.usuarioId !== usuarioId,
      ),
    };
  }

  static confirmar(
    celula: CelulaBemEstarMock,
    valor: CelulaBemEstarMock["valor"],
  ) {
    celula.#valor = valor;
  }
}

class CelulaEstadoMock {
  #progresso: ProjecaoProgressoMock = {
    alunos: new Map(),
    sequencia: 0,
    presencasRecebidas: new Set(),
  };

  get valor() {
    return this.#progresso;
  }

  static trocar(celula: CelulaEstadoMock, progresso: ProjecaoProgressoMock) {
    celula.#progresso = progresso;
  }
}

const trocarEstadoProgresso = CelulaEstadoMock.trocar;

export const criarCelulaEstadoProgresso = () => new CelulaEstadoMock();

class CelulaHistoricoTutorMock {
  readonly #saida: SaidaEventos;

  constructor(saida: SaidaEventos) {
    this.#saida = saida;
  }

  get valor() {
    return this.#saida.historicoTutor();
  }
}

class CelulaPresencasMock {
  #presencas: readonly (PresencaMock & {
    readonly fatoId: EventoDominio["id"] | null;
  })[];

  constructor(presencas: readonly PresencaMock[]) {
    this.#presencas = presencas.map((presenca) => ({
      ...presenca,
      fatoId: null,
    }));
  }

  get valor() {
    return this.#presencas;
  }

  removerTitular(empresaId: EmpresaId, usuarioId: PresencaMock["usuarioId"]) {
    this.#presencas = this.#presencas.filter(
      (item) => item.empresaId !== empresaId || item.usuarioId !== usuarioId,
    );
  }

  static trocar(
    celula: CelulaPresencasMock,
    presencas: CelulaPresencasMock["valor"],
  ) {
    celula.#presencas = presencas;
  }
}

const trocarPresencas = CelulaPresencasMock.trocar;

type FatoRecomendacaoMock = FatoDoConsumidor<"assincronas", "recomendacao">;

type RegistroRecomendacaoMock = {
  readonly decisao: RecomendacaoCalculada | null;
  readonly sinais: readonly SinalRecomendacao[];
  readonly recebidos: ReadonlySet<EventoDominio["id"]>;
};

class CelulaRecomendacaoMock {
  #titulares = new Map<string, RegistroRecomendacaoMock>();

  ler(empresaId: EmpresaId, usuarioId: UsuarioId) {
    return this.#titulares.get(JSON.stringify([empresaId, usuarioId]));
  }

  excluir(empresaId: EmpresaId, usuarioId: UsuarioId) {
    this.#titulares.delete(JSON.stringify([empresaId, usuarioId]));
  }

  static confirmar(
    celula: CelulaRecomendacaoMock,
    fato: FatoRecomendacaoMock,
    registro: RegistroRecomendacaoMock,
  ) {
    celula.#titulares.set(
      JSON.stringify([fato.empresa, titularDoFato(fato)]),
      registro,
    );
  }
}

/**
 * A tabela de saída do mock: cada ação grava o fato e registra o evento na
 * mesma operação; só depois de registrado ele é entregue a quem consome.
 * A falha de um consumidor não impede os outros, e cada consumidor é
 * idempotente pelo id do evento.
 */
export class SaidaEventos {
  #projecao = criarProjecao(0, [], [], new Map());
  readonly #falhas: FalhaEntregaMock[] = [];
  readonly #consumidores: () => ConsumidoresMock;
  readonly #tentativas = new WeakMap<EventoDominio, AbortSignal>();
  readonly #entregas = new Map<EventoDominio["id"], EntregaEvento>();
  #resultados = new Map<EventoDominio["id"], ResultadoSaidaMock["conclusao"]>();
  #notificacoes = new Map<
    Extract<
      EventoDaEmpresa,
      { tipo: "notificacao.enviada" }
    >["payload"]["notificacaoId"],
    ResultadoSaidaMock
  >();
  #despachando = false;
  readonly #reportar: (falha: FalhaEntregaMock) => undefined;

  constructor(
    reportar: (falha: FalhaEntregaMock) => undefined,
    consumidores: () => ConsumidoresMock,
  ) {
    this.#reportar = reportar;
    this.#consumidores = consumidores;
  }

  /** Os eventos registrados, do mais antigo ao mais novo. */
  get eventos(): readonly EventoDominio[] {
    return structuredClone(this.#projecao.eventos);
  }

  /** Falhas retidas no mock para diagnóstico, sem desfazer fatos já registrados. */
  get falhas(): readonly FalhaEntregaMock[] {
    return this.#falhas.slice();
  }

  conclusao(eventoId: EventoDominio["id"]) {
    const resultado = this.#resultados.get(eventoId);
    return resultado === undefined
      ? Effect.fail(new EventoSemEntregaMock({ eventoId }))
      : resultado;
  }

  criarHistoricoTutor() {
    return new CelulaHistoricoTutorMock(this);
  }

  criarCelulaPresencas(presencas: readonly PresencaMock[]) {
    return new CelulaPresencasMock(presencas);
  }

  criarCelulaRecomendacao() {
    return new CelulaRecomendacaoMock();
  }

  criarCelulaBemEstar(observacoes: readonly ObservacaoBemEstarMock[]) {
    return new CelulaBemEstarMock(observacoes);
  }

  criarCelulaExclusao(
    gate: GateTitularMock,
    identidade: ProjecaoIdentidadeMock,
    privacidade: ProjecaoPedidosPrivacidadeMock,
  ) {
    return new CelulaExclusaoMock(gate, identidade, privacidade);
  }

  confirmarExclusao(
    celula: CelulaExclusaoMock,
    capacidade: CapacidadeTitularMock,
    anterior: CelulaExclusaoMock["valor"],
    valor: CelulaExclusaoMock["valor"],
    empresas: readonly { readonly empresa: EmpresaId; readonly agora: Date }[],
    atendimento: {
      readonly empresa: EmpresaId;
      readonly agora: Date;
      readonly conteudo: Extract<
        ConteudoEvento,
        { tipo: "titular.pedido_atendido" }
      >;
    },
  ) {
    return Effect.gen({ self: this }, function* () {
      const remocoes = empresas.map(({ empresa, agora }, indice) =>
        prepararPendente(
          structuredClone({
            ...this.#envelopar(this.#projecao.sequencia + indice + 1, agora),
            empresa,
            tipo: "usuario.removido",
            payload: { usuarioId: capacidade.usuarioId },
          } satisfies EventoDominio),
        ),
      );
      const pedidoAtendido = prepararPendente(
        structuredClone({
          ...this.#envelopar(
            this.#projecao.sequencia + remocoes.length + 1,
            atendimento.agora,
          ),
          empresa: atendimento.empresa,
          ...atendimento.conteudo,
        } satisfies EventoDominio),
      );
      const pendentes = [...remocoes, pedidoAtendido];
      const projecao = this.#preparar(pendentes);
      const resultadosRemocoes = remocoes.map(({ resultado }) => resultado);
      const resultadoAtendimento = pedidoAtendido.resultado;
      const resultadosPorId = new Map(this.#resultados);
      for (const pendente of pendentes) {
        resultadosPorId.set(pendente.evento.id, pendente.resultado.conclusao);
      }
      yield* CelulaExclusaoMock.confirmar(celula, capacidade, anterior, valor);
      this.#projecao = projecao;
      this.#resultados = resultadosPorId;
      return yield* Effect.try({
        try: () => this.#despachar(),
        catch: (causa): unknown => causa,
      }).pipe(
        Effect.match({
          onSuccess: () =>
            ({
              remocoes: resultadosRemocoes,
              atendimento: resultadoAtendimento,
              despacho: { estado: "iniciado" },
            }) as const,
          onFailure: (causa) =>
            ({
              remocoes: resultadosRemocoes,
              atendimento: resultadoAtendimento,
              despacho: { estado: "falhou", causa },
            }) as const,
        }),
      );
    });
  }

  registrarCheckin(
    celula: CelulaBemEstarMock,
    checkin: CheckinMock,
    observacao: ObservacaoBemEstarMock,
    agora: Date,
    payload: Extract<
      EventoDaEmpresa,
      { tipo: "checkin.respondido" }
    >["payload"],
  ): ResultadoSaidaMock {
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, agora),
      empresa: checkin.empresaId,
      tipo: "checkin.respondido",
      payload,
    } satisfies EventoDominio);
    const pendente = prepararPendente(evento);
    const projecao = this.#preparar([pendente]);
    const anterior = celula.valor;
    const valor = {
      checkins: [...anterior.checkins, checkin],
      observacoes: [...anterior.observacoes, observacao],
    };
    CelulaBemEstarMock.confirmar(celula, valor);
    this.#projecao = projecao;
    this.#resultados.set(evento.id, pendente.resultado.conclusao);
    this.#despachar();
    return pendente.resultado;
  }

  confirmarRecomendacao(
    celula: CelulaRecomendacaoMock,
    fato: FatoRecomendacaoMock,
    registro: RegistroRecomendacaoMock,
    signal: AbortSignal,
  ): Effect.Effect<void, TentativaRecomendacaoRecusadaMock> {
    return Effect.suspend(() => {
      const abortada = () =>
        Effect.fail(
          new TentativaRecomendacaoRecusadaMock({
            eventoId: fato.id,
            motivo: "abortada",
            cause: signal.reason,
          }),
        );
      if (signal.aborted) return abortada();
      // Só o fato entregue por esta saída, na tentativa vigente, tem a
      // capacidade registrada: um fato registrado e confirmado.
      if (this.#tentativas.get(fato) !== signal)
        return Effect.fail(
          new TentativaRecomendacaoRecusadaMock({
            eventoId: fato.id,
            motivo: "nao_autorizada",
            cause: null,
          }),
        );
      const anterior = celula.ler(fato.empresa, titularDoFato(fato));
      if (anterior?.recebidos.has(fato.id)) return Effect.void;
      const decisao = registro.decisao;
      const anteriorDecisao = anterior?.decisao;
      const alterada =
        decisao !== null &&
        (anteriorDecisao === undefined ||
          anteriorDecisao === null ||
          anteriorDecisao.cursoId !== decisao.cursoId ||
          anteriorDecisao.jornadaId !== decisao.jornadaId ||
          anteriorDecisao.origem.textoVisivel !== decisao.origem.textoVisivel);
      const pendente = alterada
        ? prepararPendente(
            structuredClone({
              ...this.#envelopar(this.#projecao.sequencia + 1, new Date()),
              empresa: fato.empresa,
              tipo: "prioridade.definida",
              payload: {
                usuarioId: titularDoFato(fato),
                cursoId: decisao.cursoId,
                jornadaId: decisao.jornadaId,
                textoVisivel: decisao.origem.textoVisivel,
              },
            } satisfies EventoDominio),
          )
        : null;
      const projecao =
        pendente === null ? this.#projecao : this.#preparar([pendente]);
      if (signal.aborted) return abortada();
      CelulaRecomendacaoMock.confirmar(celula, fato, registro);
      this.#projecao = projecao;
      if (pendente !== null) {
        this.#resultados.set(pendente.evento.id, pendente.resultado.conclusao);
        this.#despachar();
      }
      return Effect.void;
    });
  }

  registrarEmpresa(
    empresas: Map<EmpresaId, Empresa>,
    empresa: Empresa,
    tipo: "empresa.criada" | "pacote.alterado",
  ) {
    const fato: ConteudoEvento =
      tipo === "empresa.criada"
        ? { tipo, payload: empresa }
        : { tipo, payload: { empresaId: empresa.id, pacote: empresa.pacote } };
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, new Date()),
      empresa: empresa.id,
      ...fato,
    } satisfies EventoDominio);
    const pendente = prepararPendente(evento);
    const projecao = this.#preparar([pendente]);
    empresas.set(empresa.id, empresa);
    this.#projecao = projecao;
    this.#resultados.set(evento.id, pendente.resultado.conclusao);
    this.#despachar();
    return pendente.resultado;
  }

  registrarPresenca(
    celula: CelulaPresencasMock,
    presenca: PresencaMock,
    agora: Date,
    payload: Extract<
      EventoDaEmpresa,
      { tipo: "presenca.registrada" }
    >["payload"],
  ): ResultadoSaidaMock {
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, agora),
      empresa: presenca.empresaId,
      tipo: "presenca.registrada",
      payload,
    } satisfies EventoDominio);
    const pendente = prepararPendente(evento);
    const projecao = this.#preparar([pendente]);
    const presencas = [...celula.valor, { ...presenca, fatoId: evento.id }];
    trocarPresencas(celula, presencas);
    this.#projecao = projecao;
    this.#resultados.set(evento.id, pendente.resultado.conclusao);
    this.#despachar();
    return pendente.resultado;
  }

  historicoTutor() {
    return this.#projecao.historicoTutor;
  }

  registrarRespostaTutor(
    empresa: EmpresaId,
    agora: Date,
    payload: Extract<EventoDominio, { tipo: "tutor.respondido" }>["payload"],
    _celula: CelulaHistoricoTutorMock,
    historico: HistoricoTutorMock,
  ): ResultadoSaidaMock {
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, agora),
      empresa,
      tipo: "tutor.respondido",
      payload,
    } satisfies EventoDominio);
    const pendente = prepararPendente(evento);
    const projecao = this.#preparar([pendente]);
    this.#projecao = { ...projecao, historicoTutor: historico };
    this.#resultados.set(evento.id, pendente.resultado.conclusao);
    this.#despachar();
    return pendente.resultado;
  }

  registrar(
    empresa: EmpresaId,
    agora: Date,
    conteudo: ConteudoEvento,
  ): ResultadoSaidaMock {
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, agora),
      empresa,
      ...conteudo,
    });
    const pendente = prepararPendente(evento);
    this.#projecao = this.#preparar([pendente]);
    this.#resultados.set(evento.id, pendente.resultado.conclusao);
    this.#despachar();
    return pendente.resultado;
  }

  registrarNotificacao(
    empresa: EmpresaId,
    agora: Date,
    payload: Extract<
      EventoDaEmpresa,
      { tipo: "notificacao.enviada" }
    >["payload"],
  ): ResultadoSaidaMock {
    const anterior = this.#notificacoes.get(payload.notificacaoId);
    if (anterior !== undefined)
      return {
        evento: structuredClone(anterior.evento),
        conclusao: anterior.conclusao,
      };
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, agora),
      empresa,
      tipo: "notificacao.enviada",
      payload,
    } satisfies EventoDominio);
    const pendente = prepararPendente(evento);
    const resultado = {
      evento: structuredClone(pendente.resultado.evento),
      conclusao: pendente.resultado.conclusao,
    };
    const projecao = this.#preparar([pendente]);
    const resultados = new Map(this.#resultados);
    resultados.set(evento.id, pendente.resultado.conclusao);
    const notificacoes = new Map(this.#notificacoes);
    notificacoes.set(payload.notificacaoId, pendente.resultado);
    this.#projecao = projecao;
    this.#resultados = resultados;
    this.#notificacoes = notificacoes;
    this.#despachar();
    return resultado;
  }

  registrarLote(
    fatos: readonly FatoSaidaMock[],
    celula: CelulaEstadoMock,
    estado: ProjecaoProgressoMock,
  ) {
    const pendentes = fatos.map(({ empresa, agora, conteudo }, indice) =>
      prepararPendente(
        structuredClone({
          ...this.#envelopar(this.#projecao.sequencia + indice + 1, agora),
          empresa,
          ...conteudo,
        }),
      ),
    );
    const projecao = this.#preparar(pendentes);
    const resultados = pendentes.map(({ resultado }) => resultado);
    trocarEstadoProgresso(celula, estado);
    this.#projecao = projecao;
    for (const pendente of pendentes) {
      this.#resultados.set(pendente.evento.id, pendente.resultado.conclusao);
    }
    this.#despachar();
    return resultados;
  }

  registrarConfiguracaoGlobal(
    agora: Date,
    payload: EventoConfiguracaoGlobal["payload"],
  ): ResultadoSaidaMock {
    const evento = structuredClone({
      ...this.#envelopar(this.#projecao.sequencia + 1, agora),
      tipo: "configuracao.alterada",
      empresa: null,
      payload,
    } satisfies EventoConfiguracaoGlobal);
    const pendente = prepararPendente(evento);
    this.#projecao = this.#preparar([pendente]);
    this.#resultados.set(evento.id, pendente.resultado.conclusao);
    this.#despachar();
    return pendente.resultado;
  }

  #envelopar(sequencia: number, agora: Date) {
    return {
      id: eventoDominioIdSchema.parse(`evento-${sequencia}`),
      versao: 1,
      ocorridoEm: agora.toISOString(),
    };
  }

  #preparar(pendentes: readonly ReturnType<typeof prepararPendente>[]) {
    const anterior = this.#projecao;
    const projecao = criarProjecao(
      anterior.sequencia + pendentes.length,
      [...anterior.eventos, ...pendentes.map(({ evento }) => evento)],
      [...anterior.pendentes, ...pendentes],
      anterior.historicoTutor,
    );
    return projecao;
  }

  #despachar() {
    if (this.#despachando) return;
    this.#despachando = true;
    const saida = this;
    // Cada pendente é entregue à parte: a falha de um não impede os outros.
    Effect.runSync(
      Effect.gen(function* () {
        while (saida.#projecao.pendentes.length > 0) {
          const atual = saida.#projecao;
          saida.#projecao = criarProjecao(
            atual.sequencia,
            atual.eventos,
            [],
            atual.historicoTutor,
          );
          for (const pendente of atual.pendentes) {
            // A entrega síncrona acontece agora; a assíncrona segue à parte e
            // conclui a entrega do evento quando todos os consumidores terminam.
            yield* Effect.try({
              try: () => saida.#publicar(pendente.evento),
              catch: (causa): unknown => causa,
            }).pipe(
              Effect.matchEffect({
                onSuccess: (restante) =>
                  Effect.forkDetach(Deferred.into(restante, pendente.entrega)),
                onFailure: (causa) =>
                  Deferred.succeed(
                    pendente.entrega,
                    saida.#falhaDespacho(pendente.evento, causa),
                  ),
              }),
            );
          }
        }
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            saida.#despachando = false;
          }),
        ),
      ),
    );
  }

  #falhaDespacho(evento: EventoDominio, causa: unknown): ResultadoEntregaMock {
    let entrega = this.#entregas.get(evento.id);
    if (entrega === undefined) {
      entrega = {
        evento,
        sincronas: new Map(),
        assincronas: new Map(),
        pendente: false,
      };
      this.#entregas.set(evento.id, entrega);
    }
    for (const [ouvinte, estado] of entrega.sincronas) {
      if (estado === "pendente") entrega.sincronas.set(ouvinte, "falhou");
    }
    for (const [ouvinte, estado] of entrega.assincronas) {
      if (estado === "pendente") entrega.assincronas.set(ouvinte, "falhou");
    }
    entrega.pendente = false;
    const falhas = this.#registrarFalhas([
      {
        eventoId: evento.id,
        tipo: evento.tipo,
        etapa: "despacho",
        causa:
          causa instanceof Error
            ? causa
            : new Error("Valor lançado não é Error", { cause: causa }),
      },
    ]);
    return { estado: "falha_de_consumidor", evento, falhas };
  }

  #publicar(evento: EventoDominio) {
    const consumidores = this.#consumidores();
    const sincronas = Object.values(consumidores.sincronas)
      .map((assinante) => assinante.selecionar(evento))
      .filter((ouvinte) => ouvinte !== null);
    const assincronas = Object.values(consumidores.assincronas)
      .map((assinante) => assinante.selecionar(evento))
      .filter((ouvinte) => ouvinte !== null);
    const entrega: EntregaEvento = {
      evento,
      sincronas: new Map(sincronas.map((ouvinte) => [ouvinte, "pendente"])),
      assincronas: new Map(assincronas.map((ouvinte) => [ouvinte, "pendente"])),
      pendente: true,
    };
    this.#entregas.set(evento.id, entrega);
    return this.#entregar(entrega, sincronas, assincronas);
  }

  #entregar(
    entrega: EntregaEvento,
    sincronas: readonly Ouvinte[],
    assincronas: readonly OuvinteAssincrono[],
  ) {
    const { evento } = entrega;
    const falhas: FalhaEntregaMock[] = [];
    // Cada ouvinte recebe à parte: a falha de um não impede os outros.
    Effect.runSync(
      Effect.forEach(
        sincronas,
        (ouvinte) => {
          entrega.sincronas.set(ouvinte, "pendente");
          return Effect.try({
            try: ouvinte,
            catch: (falha) =>
              falha instanceof Error
                ? falha
                : new Error("Valor lançado não é Error", { cause: falha }),
          }).pipe(
            Effect.flatMap((consumo) =>
              consumo === undefined ? Effect.void : consumo,
            ),
            Effect.tap(() =>
              Effect.sync(() => {
                entrega.sincronas.set(ouvinte, "entregue");
              }),
            ),
            Effect.catch((causa) =>
              Effect.sync(() => {
                entrega.sincronas.set(ouvinte, "falhou");
                falhas.push({
                  eventoId: evento.id,
                  tipo: evento.tipo,
                  etapa: "consumo",
                  causa,
                });
              }),
            ),
          );
        },
        { discard: true },
      ),
    );
    const recebidas = this.#registrarFalhas(falhas);
    // Cada consumidor assíncrono recebe à parte, ao mesmo tempo que os outros.
    return Effect.forEach(
      assincronas,
      (ouvinte) =>
        this.#entregarAssincrono(ouvinte, evento).pipe(
          Effect.tap((falhasEntrega) =>
            Effect.sync(() => {
              entrega.assincronas.set(
                ouvinte,
                falhasEntrega.some((falha) => falha.etapa === "consumo")
                  ? "falhou"
                  : "entregue",
              );
            }),
          ),
        ),
      { concurrency: "unbounded" },
    ).pipe(
      Effect.map((resultados): ResultadoEntregaMock => {
        entrega.pendente = false;
        const todas = [...recebidas, ...resultados.flat()];
        if (todas.length === 0)
          return { estado: "entregue", evento: structuredClone(evento) };
        return {
          estado: "falha_de_consumidor",
          evento: structuredClone(evento),
          falhas: todas,
        };
      }),
    );
  }

  #entregarAssincrono(ouvinte: OuvinteAssincrono, evento: EventoDominio) {
    return Effect.gen({ self: this }, function* () {
      const controlador = new AbortController();
      this.#tentativas.set(ouvinte.fato, controlador.signal);
      // O prazo vence a entrega: aborta a tentativa e interrompe o consumidor.
      const resultado = yield* Effect.exit(
        Effect.suspend(() => ouvinte.consumir(controlador.signal)),
      ).pipe(
        Effect.raceFirst(
          Effect.sleep(prazoEntregaMs).pipe(
            Effect.andThen(
              Effect.sync(() => {
                controlador.abort();
                return "expirou" as const;
              }),
            ),
          ),
        ),
        Effect.ensuring(
          Effect.sync(() => {
            this.#tentativas.delete(ouvinte.fato);
          }),
        ),
      );
      if (resultado === "expirou") {
        return this.#registrarFalhas([
          {
            eventoId: evento.id,
            tipo: evento.tipo,
            etapa: "consumo",
            causa: Cause.fail(new Cause.TimeoutError()),
          },
        ]);
      }
      if (Exit.isFailure(resultado)) {
        return this.#registrarFalhas([
          {
            eventoId: evento.id,
            tipo: evento.tipo,
            etapa: "consumo",
            causa: resultado.cause,
          },
        ]);
      }
      const nenhuma: readonly FalhaEntregaMock[] = [];
      return nenhuma;
    });
  }

  #registrarFalhas(falhas: readonly FalhaEntregaMock[]) {
    const falhasDeRegistro: FalhaEntregaMock[] = [];
    // Cada falha é relatada à parte: a falha de um relato não impede os outros.
    Effect.runSync(
      Effect.forEach(
        falhas,
        (falha) =>
          Effect.try({
            try: () => this.#reportar(falha),
            catch: (causa) =>
              causa instanceof Error
                ? causa
                : new Error("Valor lançado não é Error", { cause: causa }),
          }).pipe(
            Effect.catch((causa) =>
              Effect.sync(() => {
                falhasDeRegistro.push({
                  ...falha,
                  etapa: "registro_da_falha",
                  causa,
                });
              }),
            ),
          ),
        { discard: true },
      ),
    );
    const recebidas = [...falhas, ...falhasDeRegistro];
    this.#falhas.push(...recebidas);
    return recebidas;
  }
}
