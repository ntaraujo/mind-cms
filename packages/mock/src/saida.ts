import {
  eventoDominioIdSchema,
  type EmpresaId,
  type EventoDominio,
} from "@mind/contrato";

/** Tipo e payload de um evento do catálogo, ainda sem o envelope. */
export type ConteudoEvento = EventoDominio extends infer E
  ? E extends EventoDominio
    ? Pick<E, "tipo" | "payload">
    : never
  : never;

type Ouvinte = (evento: EventoDominio) => void;

/**
 * A tabela de saída do mock: cada ação grava o fato e registra o evento na
 * mesma operação; só depois de registrado ele é entregue a quem consome.
 * A falha de um consumidor não impede os outros, e cada consumidor é
 * idempotente pelo id do evento.
 */
export class SaidaEventos {
  readonly #eventos: EventoDominio[] = [];
  readonly #ouvintes = new Set<Ouvinte>();
  #sequencia = 0;

  /** Os eventos registrados, do mais antigo ao mais novo. */
  get eventos(): readonly EventoDominio[] {
    return this.#eventos;
  }

  registrar(
    empresa: EmpresaId,
    agora: Date,
    conteudo: ConteudoEvento,
  ): EventoDominio {
    this.#sequencia += 1;
    const evento: EventoDominio = {
      id: eventoDominioIdSchema.parse(`evento-${this.#sequencia}`),
      versao: 1,
      empresa,
      ocorridoEm: agora.toISOString(),
      ...conteudo,
    };
    this.#eventos.push(evento);
    const falhas: unknown[] = [];
    for (const ouvinte of this.#ouvintes) {
      try {
        ouvinte(evento);
      } catch (falha) {
        falhas.push(falha);
      }
    }
    if (falhas.length > 0) {
      // O fato já está gravado; a falha é do consumidor e sobe com a causa.
      queueMicrotask(() => {
        throw new AggregateError(
          falhas,
          `Consumidor do evento ${evento.tipo} falhou`,
        );
      });
    }
    return evento;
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
