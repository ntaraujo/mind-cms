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
    readonly resolver: (resultado: ResultadoEntregaMock) => void;
  }[],
) => ({ sequencia, eventos, pendentes });

/**
 * A tabela de saída do mock: cada ação grava o fato e registra o evento na
 * mesma operação; só depois de registrado ele é entregue a quem consome.
 * A falha de um consumidor não impede os outros, e cada consumidor é
 * idempotente pelo id do evento.
 */
export class SaidaEventos {
  #projecao = criarProjecao(0, [], []);
  readonly #falhas: FalhaEntregaMock[] = [];
  readonly #ouvintes = new Set<Ouvinte>();
  #despachando = false;
  readonly #reportar: (falha: FalhaEntregaMock) => void;

  constructor(reportar: (falha: FalhaEntregaMock) => void) {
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
    const lote = this.#preparar([pendente]);
    lote.confirmar();
    lote.entregar();
    return pendente.resultado;
  }

  prepararLote(fatos: readonly FatoSaidaMock[]) {
    const pendentes = fatos.map(({ empresa, agora, conteudo }, indice) =>
      prepararPendente(
        structuredClone({
          ...this.#envelopar(this.#projecao.sequencia + indice + 1, agora),
          empresa,
          ...conteudo,
        }),
      ),
    );
    return this.#preparar(pendentes);
  }

  registrarLote(fatos: readonly FatoSaidaMock[]) {
    const lote = this.prepararLote(fatos);
    lote.confirmar();
    lote.entregar();
    return lote.resultados;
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
    const lote = this.#preparar([pendente]);
    lote.confirmar();
    lote.entregar();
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
    );
    const resultados = pendentes.map(({ resultado }) => resultado);
    let confirmada = false;
    let entregue = false;
    return {
      resultados,
      confirmar: () => {
        if (confirmada || this.#projecao !== anterior) {
          throw new Error("Lote já confirmado ou projeção de saída alterada");
        }
        this.#projecao = projecao;
        confirmada = true;
      },
      entregar: () => {
        if (!confirmada || entregue) {
          throw new Error("Lote não confirmado ou já entregue");
        }
        entregue = true;
        this.#despachar();
      },
    };
  }

  #despachar() {
    if (this.#despachando) return;
    this.#despachando = true;
    while (this.#projecao.pendentes.length > 0) {
      const atual = this.#projecao;
      this.#projecao = criarProjecao(atual.sequencia, atual.eventos, []);
      for (const pendente of atual.pendentes) {
        pendente.resolver(this.#publicar(pendente.evento));
      }
    }
    this.#despachando = false;
  }

  #publicar(evento: EventoDominio): ResultadoEntregaMock {
    const falhas: FalhaEntregaMock[] = [];
    for (const ouvinte of this.#ouvintes) {
      try {
        ouvinte(structuredClone(evento));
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
    if (falhas.length === 0)
      return { estado: "entregue", evento: structuredClone(evento) };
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
    return {
      estado: "falha_de_consumidor",
      evento: structuredClone(evento),
      falhas: recebidas,
    };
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
