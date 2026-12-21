import {
  eventoDominioIdSchema,
  type EmpresaId,
  type EventoConfiguracaoGlobal,
  type EventoDaEmpresa,
  type EventoDominio,
} from "@mind/contrato";

/** Tipo e payload de um evento do catálogo, ainda sem o envelope. */
export type ConteudoEvento = EventoDaEmpresa extends infer E
  ? E extends EventoDaEmpresa
    ? Pick<E, "tipo" | "payload">
    : never
  : never;

type Ouvinte = (evento: EventoDominio) => void;

type FatoSaidaMock = {
  readonly empresa: EmpresaId;
  readonly agora: Date;
  readonly conteudo: ConteudoEvento;
};

export interface FalhaEntregaMock {
  readonly eventoId: EventoDominio["id"];
  readonly tipo: EventoDominio["tipo"];
  readonly etapa: "consumo" | "registro_da_falha";
  readonly causa: Error;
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

/**
 * A tabela de saída do mock: cada ação grava o fato e registra o evento na
 * mesma operação; só depois de registrado ele é entregue a quem consome.
 * A falha de um consumidor não impede os outros, e cada consumidor é
 * idempotente pelo id do evento.
 */
export class SaidaEventos {
  readonly #eventos: EventoDominio[] = [];
  readonly #falhas: FalhaEntregaMock[] = [];
  readonly #ouvintes = new Set<Ouvinte>();
  readonly #pendentes: {
    readonly evento: EventoDominio;
    readonly resolver: (resultado: ResultadoEntregaMock) => void;
  }[] = [];
  #despachando = false;
  #sequencia = 0;
  readonly #reportar: (falha: FalhaEntregaMock) => void;

  constructor(reportar: (falha: FalhaEntregaMock) => void) {
    this.#reportar = reportar;
  }

  /** Os eventos registrados, do mais antigo ao mais novo. */
  get eventos(): readonly EventoDominio[] {
    return this.#eventos;
  }

  /** Falhas retidas no mock para diagnóstico, sem desfazer fatos já registrados. */
  get falhas(): readonly FalhaEntregaMock[] {
    return this.#falhas.slice();
  }

  registrar(
    empresa: EmpresaId,
    agora: Date,
    conteudo: ConteudoEvento,
  ): ResultadoSaidaMock {
    const evento = { ...this.#envelopar(agora), empresa, ...conteudo };
    this.#eventos.push(evento);
    const resultado = this.#agendar(evento);
    this.#despachar();
    return resultado;
  }

  registrarLote(
    fatos: readonly FatoSaidaMock[],
  ): readonly ResultadoSaidaMock[] {
    const eventos = fatos.map(({ empresa, agora, conteudo }) => ({
      ...this.#envelopar(agora),
      empresa,
      ...conteudo,
    }));
    this.#eventos.push(...eventos);
    const resultados = eventos.map((evento) => this.#agendar(evento));
    this.#despachar();
    return resultados;
  }

  registrarConfiguracaoGlobal(
    agora: Date,
    payload: EventoConfiguracaoGlobal["payload"],
  ): ResultadoSaidaMock {
    const evento = {
      ...this.#envelopar(agora),
      tipo: "configuracao.alterada",
      empresa: null,
      payload,
    } satisfies EventoConfiguracaoGlobal;
    this.#eventos.push(evento);
    const resultado = this.#agendar(evento);
    this.#despachar();
    return resultado;
  }

  #envelopar(agora: Date) {
    this.#sequencia += 1;
    return {
      id: eventoDominioIdSchema.parse(`evento-${this.#sequencia}`),
      versao: 1,
      ocorridoEm: agora.toISOString(),
    };
  }

  #agendar(evento: EventoDominio) {
    const { promise, resolve } = Promise.withResolvers<ResultadoEntregaMock>();
    this.#pendentes.push({ evento, resolver: resolve });
    return { evento, conclusao: promise };
  }

  #despachar() {
    if (this.#despachando) return;
    this.#despachando = true;
    for (const pendente of this.#pendentes) {
      pendente.resolver(this.#publicar(pendente.evento));
    }
    this.#pendentes.length = 0;
    this.#despachando = false;
  }

  #publicar(evento: EventoDominio): ResultadoEntregaMock {
    const falhas: FalhaEntregaMock[] = [];
    for (const ouvinte of this.#ouvintes) {
      try {
        ouvinte(evento);
      } catch (falha) {
        falhas.push({
          eventoId: evento.id,
          tipo: evento.tipo,
          etapa: "consumo",
          causa:
            falha instanceof Error
              ? falha
              : new Error("Valor lançado não é Error", { cause: falha }),
        });
      }
    }
    if (falhas.length === 0) return { estado: "entregue", evento };
    const falhasDeRegistro: FalhaEntregaMock[] = [];
    for (const falha of falhas) {
      try {
        this.#reportar(falha);
      } catch (causa) {
        falhasDeRegistro.push({
          ...falha,
          etapa: "registro_da_falha",
          causa:
            causa instanceof Error
              ? causa
              : new Error("Valor lançado não é Error", { cause: causa }),
        });
      }
    }
    const recebidas = [...falhas, ...falhasDeRegistro];
    this.#falhas.push(...recebidas);
    return { estado: "falha_de_consumidor", evento, falhas: recebidas };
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
}
