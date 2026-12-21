import {
  eventoDominioIdSchema,
  type EmpresaId,
  type EventoConfiguracaoGlobal,
  type EventoDaEmpresa,
  type EventoDominio,
  type FalhaConsumoEventoMock,
} from "@mind/contrato";
import { Cause, Effect, Exit } from "effect";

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

const prazoEntregaMs = 8_000;

export interface FalhaEntregaMock {
  readonly eventoId: EventoDominio["id"];
  readonly tipo: EventoDominio["tipo"];
  readonly etapa: "consumo" | "registro_da_falha";
  readonly causa:
    Error | Cause.Cause<FalhaConsumoEventoMock | Cause.TimeoutError>;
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
    return this.#publicar({
      ...this.#envelopar(agora),
      empresa,
      ...conteudo,
    });
  }

  registrarConfiguracaoGlobal(
    agora: Date,
    payload: EventoConfiguracaoGlobal["payload"],
  ): ResultadoSaidaMock {
    return this.#publicar({
      ...this.#envelopar(agora),
      tipo: "configuracao.alterada",
      empresa: null,
      payload,
    });
  }

  #envelopar(agora: Date) {
    this.#sequencia += 1;
    return {
      id: eventoDominioIdSchema.parse(`evento-${this.#sequencia}`),
      versao: 1,
      ocorridoEm: agora.toISOString(),
    };
  }

  #publicar(evento: EventoDominio): ResultadoSaidaMock {
    evento = this.#capturar(evento);
    this.#eventos.push(evento);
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

  async #entregarAssincrono(ouvinte: OuvinteAssincrono, evento: EventoDominio) {
    const controlador = new AbortController();
    let prazoEsgotado = false;
    const temporizador = setTimeout(() => {
      prazoEsgotado = true;
      controlador.abort();
    }, prazoEntregaMs);
    const resultado = await Effect.runPromiseExit(
      Effect.suspend(() => ouvinte(evento, controlador.signal)).pipe(
        Effect.onInterrupt(() => Effect.sync(() => controlador.abort())),
        Effect.timeout(prazoEntregaMs),
      ),
    ).finally(() => clearTimeout(temporizador));
    if (prazoEsgotado) {
      const prazo = Cause.fail(new Cause.TimeoutError());
      return this.#registrarFalhas([
        {
          eventoId: evento.id,
          tipo: evento.tipo,
          etapa: "consumo",
          causa: Exit.isFailure(resultado)
            ? Cause.combine(resultado.cause, prazo)
            : prazo,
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
