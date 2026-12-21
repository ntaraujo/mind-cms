import {
  eventoDominioIdSchema,
  type EmpresaId,
  type EventoConfiguracaoGlobal,
  type EventoDaEmpresa,
  type EventoDominio,
  type FalhaConsumoEventoMock,
  type RecomendacaoCalculada,
  type SinalRecomendacao,
  type UsuarioId,
} from "@mind/contrato";
import { Cause, Effect, Exit, Semaphore } from "effect";

import type { ProjecaoProgressoMock } from "./estado";
import type { CheckinMock } from "./bem-estar";
import type { ObservacaoBemEstarMock } from "./bem-estar-agregados";
import type { PresencaMock } from "./eventos-ao-vivo-dados";
import type { HistoricoTutorMock } from "./tutor";
import type { ProjecaoIdentidadeMock } from "./identidade-navegador";
import type { ProjecaoPedidosPrivacidadeMock } from "./privacidade";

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

type Ouvinte = (evento: EventoDominio) => undefined;
type OuvinteAssincrono = (
  evento: EventoDominio,
  signal: AbortSignal,
) => Effect.Effect<void, FalhaConsumoEventoMock>;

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
  readonly conclusao: Promise<ResultadoEntregaMock>;
};

const prepararPendente = (evento: EventoDominio) => {
  const { promise, resolve } = Promise.withResolvers<ResultadoEntregaMock>();
  return {
    evento,
    resolver: resolve,
    resultado: { evento: structuredClone(evento), conclusao: promise },
  };
};

const criarProjecao = (
  sequencia: number,
  eventos: readonly EventoDominio[],
  pendentes: readonly {
    readonly evento: EventoDominio;
    readonly resolver: (
      resultado: ResultadoEntregaMock | PromiseLike<ResultadoEntregaMock>,
    ) => void;
  }[],
  historicoTutor: HistoricoTutorMock,
) => ({ sequencia, eventos, pendentes, historicoTutor });

class CelulaExclusaoMock {
  readonly #saida: SaidaEventos;
  readonly #gate: GateTitularMock;
  #valor: {
    readonly identidade: ProjecaoIdentidadeMock;
    readonly privacidade: ProjecaoPedidosPrivacidadeMock;
  };

  constructor(
    saida: SaidaEventos,
    gate: GateTitularMock,
    identidade: ProjecaoIdentidadeMock,
    privacidade: ProjecaoPedidosPrivacidadeMock,
  ) {
    this.#saida = saida;
    this.#gate = gate;
    this.#valor = { identidade, privacidade };
  }

  get valor() {
    return this.#valor;
  }

  static confirmar(
    celula: CelulaExclusaoMock,
    saida: SaidaEventos,
    capacidade: object,
    anterior: CelulaExclusaoMock["valor"],
    valor: CelulaExclusaoMock["valor"],
  ) {
    if (celula.#saida !== saida) throw new Error("Célula de outra saída");
    if (celula.#valor !== anterior) throw new Error("Projeção obsoleta");
    if (!GateTitularMock.consumir(celula.#gate, capacidade))
      throw new Error("Capacidade de titular inválida");
    celula.#valor = valor;
  }
}

class CelulaBemEstarMock {
  readonly #saida: SaidaEventos;
  #valor: {
    readonly checkins: readonly CheckinMock[];
    readonly observacoes: readonly ObservacaoBemEstarMock[];
  };

  constructor(
    saida: SaidaEventos,
    observacoes: readonly ObservacaoBemEstarMock[],
  ) {
    this.#saida = saida;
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
    saida: SaidaEventos,
    valor: CelulaBemEstarMock["valor"],
  ) {
    if (celula.#saida !== saida) throw new Error("Célula de outra saída");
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

  static pertence(celula: CelulaHistoricoTutorMock, saida: SaidaEventos) {
    return celula.#saida === saida;
  }
}

const pertenceASaida = CelulaHistoricoTutorMock.pertence;

class CelulaPresencasMock {
  readonly #saida: SaidaEventos;
  #presencas: readonly (PresencaMock & {
    readonly fatoId: EventoDominio["id"] | null;
  })[];

  constructor(saida: SaidaEventos, presencas: readonly PresencaMock[]) {
    this.#saida = saida;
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

  static pertence(celula: CelulaPresencasMock, saida: SaidaEventos) {
    return celula.#saida === saida;
  }

  static trocar(
    celula: CelulaPresencasMock,
    presencas: CelulaPresencasMock["valor"],
  ) {
    celula.#presencas = presencas;
  }
}

const pertencePresencasASaida = CelulaPresencasMock.pertence;
const trocarPresencas = CelulaPresencasMock.trocar;

type FatoRecomendacaoMock = Extract<
  EventoDominio,
  {
    tipo:
      | "matricula.criada"
      | "aula.concluida"
      | "curso.concluido"
      | "trilha.concluida"
      | "sinal.recebido";
  }
>;

type RegistroRecomendacaoMock = {
  readonly decisao: RecomendacaoCalculada | null;
  readonly sinais: readonly SinalRecomendacao[];
  readonly recebidos: ReadonlySet<EventoDominio["id"]>;
};

class CelulaRecomendacaoMock {
  readonly #saida: SaidaEventos;
  #titulares = new Map<string, RegistroRecomendacaoMock>();

  constructor(saida: SaidaEventos) {
    this.#saida = saida;
  }

  ler(empresaId: EmpresaId, usuarioId: UsuarioId) {
    return this.#titulares.get(JSON.stringify([empresaId, usuarioId]));
  }

  excluir(empresaId: EmpresaId, usuarioId: UsuarioId) {
    this.#titulares.delete(JSON.stringify([empresaId, usuarioId]));
  }

  static confirmar(
    celula: CelulaRecomendacaoMock,
    saida: SaidaEventos,
    fato: FatoRecomendacaoMock,
    registro: RegistroRecomendacaoMock,
  ) {
    if (celula.#saida !== saida) throw new Error("Célula de outra saída");
    celula.#titulares.set(
      JSON.stringify([fato.empresa, fato.payload.usuarioId]),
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
  readonly #ouvintes = new Set<Ouvinte>();
  readonly #ouvintesAssincronos = new Set<OuvinteAssincrono>();
  readonly #tentativas = new WeakMap<EventoDominio, AbortSignal>();
  readonly #entregas = new Map<EventoDominio["id"], EntregaEvento>();
  #resultados = new Map<EventoDominio["id"], Promise<ResultadoEntregaMock>>();
  #notificacoes = new Map<
    Extract<
      EventoDaEmpresa,
      { tipo: "notificacao.enviada" }
    >["payload"]["notificacaoId"],
    ResultadoSaidaMock
  >();
  #despachando = false;
  readonly #reportar: (falha: FalhaEntregaMock) => undefined;

  constructor(reportar: (falha: FalhaEntregaMock) => undefined) {
    this.#reportar = reportar;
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
    if (resultado === undefined) throw new Error("Evento sem entrega");
    return resultado;
  }

  reentregar(eventoId: EventoDominio["id"]) {
    const entrega = this.#entregas.get(eventoId);
    if (entrega === undefined) throw new Error("Evento sem entrega iniciada");
    const anterior = this.conclusao(eventoId);
    if (entrega.pendente) return anterior;
    const sincronas = [...entrega.sincronas]
      .filter(([, estado]) => estado === "falhou")
      .map(([ouvinte]) => ouvinte);
    const assincronas = [...entrega.assincronas]
      .filter(([, estado]) => estado === "falhou")
      .map(([ouvinte]) => ouvinte);
    if (sincronas.length === 0 && assincronas.length === 0) return anterior;
    const { promise, resolve } = Promise.withResolvers<ResultadoEntregaMock>();
    entrega.pendente = true;
    this.#resultados.set(eventoId, promise);
    Effect.runSync(
      Effect.try({
        try: () => resolve(this.#entregar(entrega, sincronas, assincronas)),
        catch: (causa): unknown => causa,
      }).pipe(
        Effect.catch((causa) =>
          Effect.sync(() =>
            resolve(this.#falhaDespacho(entrega.evento, causa)),
          ),
        ),
      ),
    );
    return promise;
  }

  criarHistoricoTutor() {
    return new CelulaHistoricoTutorMock(this);
  }

  criarCelulaPresencas(presencas: readonly PresencaMock[]) {
    return new CelulaPresencasMock(this, presencas);
  }

  criarCelulaRecomendacao() {
    return new CelulaRecomendacaoMock(this);
  }

  criarCelulaBemEstar(observacoes: readonly ObservacaoBemEstarMock[]) {
    return new CelulaBemEstarMock(this, observacoes);
  }

  criarCelulaExclusao(
    gate: GateTitularMock,
    identidade: ProjecaoIdentidadeMock,
    privacidade: ProjecaoPedidosPrivacidadeMock,
  ) {
    return new CelulaExclusaoMock(this, gate, identidade, privacidade);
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
    CelulaExclusaoMock.confirmar(celula, this, capacidade, anterior, valor);
    this.#projecao = projecao;
    this.#resultados = resultadosPorId;
    return Effect.runSync(
      Effect.try({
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
      ),
    );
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
    CelulaBemEstarMock.confirmar(celula, this, valor);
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
  ) {
    signal.throwIfAborted();
    if (this.#tentativas.get(fato) !== signal)
      throw new Error("Tentativa de recomendação não autorizada");
    const confirmado = this.#projecao.eventos.find(
      (evento) => evento.id === fato.id,
    );
    if (
      confirmado === undefined ||
      confirmado.tipo !== fato.tipo ||
      confirmado.empresa !== fato.empresa ||
      !("usuarioId" in confirmado.payload) ||
      confirmado.payload.usuarioId !== fato.payload.usuarioId
    )
      throw new Error("Fato de recomendação não confirmado");
    const anterior = celula.ler(fato.empresa, fato.payload.usuarioId);
    if (anterior?.recebidos.has(fato.id)) return;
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
              usuarioId: fato.payload.usuarioId,
              cursoId: decisao.cursoId,
              jornadaId: decisao.jornadaId,
              textoVisivel: decisao.origem.textoVisivel,
            },
          } satisfies EventoDominio),
        )
      : null;
    const projecao =
      pendente === null ? this.#projecao : this.#preparar([pendente]);
    signal.throwIfAborted();
    CelulaRecomendacaoMock.confirmar(celula, this, fato, registro);
    this.#projecao = projecao;
    if (pendente !== null) {
      this.#resultados.set(pendente.evento.id, pendente.resultado.conclusao);
      this.#despachar();
    }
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
    if (!pertencePresencasASaida(celula, this))
      throw new Error("Célula de outra saída");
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
    celula: CelulaHistoricoTutorMock,
    historico: HistoricoTutorMock,
  ): ResultadoSaidaMock {
    if (!pertenceASaida(celula, this)) throw new Error("Célula de outra saída");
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
        conclusao: this.conclusao(anterior.evento.id),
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

  #capturar(evento: EventoDominio) {
    const copia = structuredClone(evento);
    this.#congelar(copia);
    return copia;
  }

  #congelar(objeto: object): undefined {
    for (const valor of Object.values(objeto)) {
      if (typeof valor === "object" && valor !== null) {
        this.#congelar(valor);
      }
    }
    Object.freeze(objeto);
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
            yield* Effect.try({
              try: () => pendente.resolver(saida.#publicar(pendente.evento)),
              catch: (causa): unknown => causa,
            }).pipe(
              Effect.catch((causa) =>
                Effect.sync(() =>
                  pendente.resolver(
                    saida.#falhaDespacho(pendente.evento, causa),
                  ),
                ),
              ),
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
        sincronas: new Map(
          [...this.#ouvintes].map((ouvinte) => [ouvinte, "falhou"]),
        ),
        assincronas: new Map(
          [...this.#ouvintesAssincronos].map((ouvinte) => [ouvinte, "falhou"]),
        ),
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
    const sincronas = [...this.#ouvintes];
    const assincronas = [...this.#ouvintesAssincronos];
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
            try: () => {
              ouvinte(structuredClone(evento));
              entrega.sincronas.set(ouvinte, "entregue");
            },
            catch: (falha) =>
              falha instanceof Error
                ? falha
                : new Error("Valor lançado não é Error", { cause: falha }),
          }).pipe(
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
    const entregas = assincronas.map((ouvinte) => {
      entrega.assincronas.set(ouvinte, "pendente");
      return this.#entregarAssincrono(ouvinte, evento).then((falhasEntrega) => {
        entrega.assincronas.set(
          ouvinte,
          falhasEntrega.some((falha) => falha.etapa === "consumo")
            ? "falhou"
            : "entregue",
        );
        return falhasEntrega;
      });
    });
    return Promise.all(entregas).then((assincronas): ResultadoEntregaMock => {
      entrega.pendente = false;
      const todas = [...recebidas, ...assincronas.flat()];
      if (todas.length === 0)
        return { estado: "entregue", evento: structuredClone(evento) };
      return {
        estado: "falha_de_consumidor",
        evento: structuredClone(evento),
        falhas: todas,
      };
    });
  }

  async #entregarAssincrono(ouvinte: OuvinteAssincrono, evento: EventoDominio) {
    const controlador = new AbortController();
    const fato = this.#capturar(evento);
    this.#tentativas.set(fato, controlador.signal);
    const prazo = Promise.withResolvers<"expirou">();
    const temporizador = setTimeout(() => {
      prazo.resolve("expirou");
      controlador.abort();
    }, prazoEntregaMs);
    const execucao = Effect.runPromiseExit(
      Effect.suspend(() => ouvinte(fato, controlador.signal)),
      { signal: controlador.signal },
    );
    // Nenhuma das duas rejeita: a execução devolve o Exit e o prazo só resolve.
    const resultado = await Effect.runPromise(
      Effect.promise(() => Promise.race([execucao, prazo.promise])).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            clearTimeout(temporizador);
            this.#tentativas.delete(fato);
          }),
        ),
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
    return [];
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

  /**
   * Passa a entregar os próximos eventos ao consumidor. Os já registrados
   * ficam em `eventos`, para ele recompor o próprio estado na partida.
   */
  ouvir(ouvinte: Ouvinte): () => void {
    this.#ouvintes.add(ouvinte);
    return () => {
      this.#ouvintes.delete(ouvinte);
    };
  }

  ouvirAssincrono(ouvinte: OuvinteAssincrono): () => void {
    this.#ouvintesAssincronos.add(ouvinte);
    return () => {
      this.#ouvintesAssincronos.delete(ouvinte);
    };
  }
}
