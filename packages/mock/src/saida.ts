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

type Ouvinte = (evento: EventoDominio) => undefined;
type OuvinteAssincrono = (
  evento: EventoDominio,
  signal: AbortSignal,
) => Promise<void>;

const prazoEntregaMs = 8_000;

export interface FalhaEntregaMock {
  readonly eventoId: EventoDominio["id"];
  readonly tipo: EventoDominio["tipo"];
  readonly etapa: "consumo" | "registro_da_falha";
  readonly causa: Error;
}

export type ResultadoSaidaMock =
  | {
      readonly estado: "entregue";
      readonly evento: EventoDominio;
      readonly conclusao: Promise<readonly FalhaEntregaMock[]>;
    }
  | {
      readonly estado: "falha_de_consumidor";
      readonly evento: EventoDominio;
      readonly falhas: readonly FalhaEntregaMock[];
      readonly conclusao: Promise<readonly FalhaEntregaMock[]>;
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
  readonly #ouvintesAssincronos = new Set<OuvinteAssincrono>();
  #sequencia = 0;
  readonly #reportar: (falha: FalhaEntregaMock) => undefined;

  constructor(reportar: (falha: FalhaEntregaMock) => undefined) {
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
    return this.registrarParaEntrega(empresa, agora, conteudo)();
  }

  registrarParaEntrega(
    empresa: EmpresaId,
    agora: Date,
    conteudo: ConteudoEvento,
  ) {
    return this.#registrarParaEntrega({
      ...this.#envelopar(agora),
      empresa,
      ...conteudo,
    });
  }

  registrarConfiguracaoGlobal(
    agora: Date,
    payload: EventoConfiguracaoGlobal["payload"],
  ): ResultadoSaidaMock {
    return this.#registrarParaEntrega({
      ...this.#envelopar(agora),
      tipo: "configuracao.alterada",
      empresa: null,
      payload,
    })();
  }

  #envelopar(agora: Date) {
    this.#sequencia += 1;
    return {
      id: eventoDominioIdSchema.parse(`evento-${this.#sequencia}`),
      versao: 1,
      ocorridoEm: agora.toISOString(),
    };
  }

  #registrarParaEntrega(evento: EventoDominio) {
    this.#eventos.push(evento);
    let entregue = false;
    return () => {
      if (entregue) throw new Error("Evento já entregue");
      entregue = true;
      return this.#publicar(evento);
    };
  }

  #publicar(evento: EventoDominio): ResultadoSaidaMock {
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
    const recebidas = this.#registrarFalhas(falhas);
    const entregas = [...this.#ouvintesAssincronos].map((ouvinte) =>
      this.#entregarAssincrono(ouvinte, evento),
    );
    const conclusao = Promise.all(entregas).then((resultados) =>
      resultados.flat(),
    );
    if (recebidas.length === 0)
      return { estado: "entregue", evento, conclusao };
    return {
      estado: "falha_de_consumidor",
      evento,
      falhas: recebidas,
      conclusao,
    };
  }

  async #entregarAssincrono(ouvinte: OuvinteAssincrono, evento: EventoDominio) {
    const controlador = new AbortController();
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const prazo = new Promise<never>((_, rejeitar) => {
      temporizador = setTimeout(() => {
        const causa = new Error("Prazo da entrega do evento esgotado");
        rejeitar(causa);
        controlador.abort(causa);
      }, prazoEntregaMs);
    });
    try {
      await Promise.race([ouvinte(evento, controlador.signal), prazo]);
      return [];
    } catch (falha) {
      return this.#registrarFalhas([
        {
          eventoId: evento.id,
          tipo: evento.tipo,
          etapa: "consumo",
          causa:
            falha instanceof Error
              ? falha
              : new Error("Valor lançado não é Error", { cause: falha }),
        },
      ]);
    } finally {
      clearTimeout(temporizador);
    }
  }

  #registrarFalhas(falhas: readonly FalhaEntregaMock[]) {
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
