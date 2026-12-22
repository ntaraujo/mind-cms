import type { EventoDominio, EventoDominioId } from "@mind/contrato";
import { Cause, Data, Effect, Result } from "effect";
import { isSqlError } from "effect/sql/SqlError";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";

import type { eventosSaida } from "../banco/schema";

export type DesfechoPublicacao = NonNullable<
  typeof eventosSaida.$inferSelect.desfechoPublicacao
>;

export class FalhaRegistroDesfecho extends Data.TaggedError(
  "FalhaRegistroDesfecho",
)<{
  readonly causa: Error;
}> {}

export class FalhaPreparacaoPublicacao extends Data.TaggedError(
  "FalhaPreparacaoPublicacao",
)<{
  readonly causa: Error;
}> {}

export class PrazoPreparacaoPublicacao extends Data.TaggedError(
  "PrazoPreparacaoPublicacao",
)<{}> {}

export interface PortaDesfechoPublicacao {
  readonly tentativaPublicacaoId: string;
  readonly preparar: (
    expiraEm: string,
  ) => Effect.Effect<"preparada" | "aceita", FalhaPreparacaoPublicacao>;
  readonly registrarDesfecho: (
    resultado:
      | { etapa: "preparacao"; desfecho: Exclude<DesfechoPublicacao, "aceita"> }
      | { etapa: "envio"; desfecho: DesfechoPublicacao },
  ) => Effect.Effect<void, FalhaRegistroDesfecho>;
}

export class ErroPublicacao extends Data.TaggedError("ErroPublicacao")<{
  readonly tipo: EventoDominio["tipo"];
  readonly causa: Error;
}> {}

export class FalhaPublicacaoTopico extends Data.TaggedError(
  "FalhaPublicacaoTopico",
)<{
  readonly tipo: EventoDominio["tipo"];
  readonly eventos: ReadonlyArray<EventoDominioId>;
  readonly causa: ErroPublicacao;
}> {}

export class FalhaPublicacaoEventos extends Data.TaggedError(
  "FalhaPublicacaoEventos",
)<{
  readonly causas: ReadonlyArray<FalhaPublicacaoTopico>;
}> {}

export class FatoParaPublicacao {
  readonly #evento: EventoDominio;
  readonly #porta: PortaDesfechoPublicacao;

  constructor(
    evento: EventoDominio,
    vincular: (eventoId: EventoDominioId) => PortaDesfechoPublicacao,
  ) {
    this.#evento = structuredClone(evento);
    this.#porta = vincular(this.#evento.id);
    Object.freeze(this);
  }

  get evento() {
    return structuredClone(this.#evento);
  }

  get tentativaPublicacaoId() {
    return this.#porta.tentativaPublicacaoId;
  }

  registrarDesfecho(desfecho: DesfechoPublicacao) {
    return this.#porta.registrarDesfecho({ etapa: "envio", desfecho });
  }

  registrarFalhaPreparacao(causa: FalhaPreparacaoPublicacao) {
    return this.#porta.registrarDesfecho({
      etapa: "preparacao",
      desfecho:
        causa.causa instanceof PrazoPreparacaoPublicacao ||
        Cause.isTimeoutError(causa.causa)
          ? "prazo"
          : "falhou",
    });
  }

  preparar(expiraEm: string) {
    return this.#porta.preparar(expiraEm);
  }
}

export interface PublicadorEventos {
  readonly publicarTopico: (
    tipo: EventoDominio["tipo"],
    eventos: ReadonlyArray<EventoDominio>,
  ) => Effect.Effect<void, ErroPublicacao>;
}

export const diagnosticarCausa = (causa: Error) => {
  if (Cause.isTimeoutError(causa) || causa instanceof PrazoPreparacaoPublicacao)
    return "prazo" as const;
  const origem = causa instanceof EffectDrizzleQueryError ? causa.cause : causa;
  if (isSqlError(origem)) {
    if (origem.reason._tag === "LockTimeoutError") return "bloqueio" as const;
    return "banco_sql" as const;
  }
  if (causa instanceof EffectDrizzleQueryError) return "consulta" as const;
  if ("_tag" in causa) {
    switch (causa._tag) {
      case "FalhaBloqueioBanco":
        return "bloqueio" as const;
      case "DisputaPreparacaoPublicacao":
      case "DisputaPreparacaoIdentidade":
        return "disputa_preparacao" as const;
      case "EventoSaidaNaoAtualizado":
      case "EventoIdentidadeNaoAtualizado":
        return "geracao_nao_atualizada" as const;
      case "FalhaCoordenacao":
        return "coordenacao" as const;
      case "FalhaTransacaoAmbiente":
        return "transacao_ambiente" as const;
      case "ErroIdentidade":
        return "banco_identidade" as const;
      case "FalhasPublicacaoEntregasWebhook":
        return "publicacao_webhook" as const;
    }
  }
  if (causa instanceof TypeError) return "tipo" as const;
  if (causa instanceof RangeError) return "intervalo" as const;
  return "erro_sem_classificacao" as const;
};

const diagnosticarEnvio = (erro: Error) => {
  const direta = diagnosticarCausa(erro);
  if (direta !== "erro_sem_classificacao") return direta;
  if (erro.cause instanceof Error) {
    const origem = diagnosticarCausa(erro.cause);
    if (origem !== "erro_sem_classificacao") return origem;
  }
  return "rejeicao_fila" as const;
};

export const criarReceptorDesfechos = () => {
  const desfechos: DesfechoEvento[] = [];
  let decidido = false;
  const receber: ReceptorDesfecho = (desfecho) => {
    if (decidido) return relatar(desfecho);
    desfechos.push(desfecho);
  };
  const falhas = () =>
    desfechos.filter(
      (item) =>
        item.estado !== "ja_aceita" &&
        (item.estado !== "publicado" ||
          Result.isFailure(item.publicacao) ||
          Result.isFailure(item.registro)),
    );
  const relatar = (item: DesfechoEvento) => {
    if (item.estado === "ja_aceita") return;
    const referencia = {
      eventoId: item.eventoId,
      tentativaPublicacaoId: item.tentativaPublicacaoId,
      topico: item.tipo,
    };
    if (item.estado === "preparacao_falhou") {
      console.error("FalhaPreparacaoPublicacao", {
        ...referencia,
        causa: diagnosticarCausa(item.causa.causa),
      });
    } else if (item.estado === "prazo_topico") {
      console.error("PrazoPublicacao", { ...referencia, causa: "prazo" });
    } else if (Result.isFailure(item.publicacao)) {
      const erro = item.publicacao.failure.causa.causa;
      console.error(
        Cause.isTimeoutError(erro) ? "PrazoPublicacao" : "FalhaPublicacao",
        {
          ...referencia,
          causa: diagnosticarEnvio(erro),
        },
      );
    }
    if (Result.isFailure(item.registro)) {
      console.error(
        Cause.isTimeoutError(item.registro.failure.causa)
          ? "PrazoRegistroDesfecho"
          : "FalhaRegistroDesfecho",
        {
          ...referencia,
          causa: diagnosticarCausa(item.registro.failure.causa),
        },
      );
    }
  };
  const decidir = () => {
    decidido = true;
    for (const item of desfechos) relatar(item);
  };
  return { receber, falhas, decidir };
};

export const publicarEventosPosCommit = (
  publicador: PublicadorEventos,
  fatos: ReadonlyArray<FatoParaPublicacao>,
  despertarEm: number,
) =>
  Effect.gen(function* () {
    const porTipo = new Map<EventoDominio["tipo"], Array<FatoParaPublicacao>>();
    for (const fato of fatos) {
      const atuais = porTipo.get(fato.evento.tipo);
      if (atuais === undefined) {
        porTipo.set(fato.evento.tipo, [fato]);
      } else {
        atuais.push(fato);
      }
    }
    const resultados = yield* Effect.forEach(
      [...porTipo.entries()],
      ([tipo, fatosDoTipo]) =>
        Effect.gen(function* () {
          const inicio = Date.now();
          const prazo =
            inicio < despertarEm
              ? despertarEm
              : Math.min(inicio + 30_000, despertarEm + 55_000);
          const prazoPreparacao = Math.min(
            inicio + 10_000,
            despertarEm + 25_000,
            prazo,
          );
          const expiraEm = new Date(prazo).toISOString();
          const preparacoes = yield* Effect.forEach(
            fatosDoTipo,
            (fato) =>
              Effect.suspend(() => {
                const restante = prazoPreparacao - Date.now();
                if (restante <= 0) {
                  return Effect.fail(
                    new FalhaPreparacaoPublicacao({
                      causa: new PrazoPreparacaoPublicacao(),
                    }),
                  );
                }
                return fato.preparar(expiraEm).pipe(
                  Effect.timeout(restante),
                  Effect.catchTag("TimeoutError", (causa) =>
                    Effect.fail(new FalhaPreparacaoPublicacao({ causa })),
                  ),
                );
              }).pipe(
                Effect.result,
                Effect.map((resultado) => ({ fato, resultado })),
              ),
            { concurrency: "unbounded" },
          );
          const prontos = preparacoes.flatMap(({ fato, resultado }) =>
            Result.isSuccess(resultado) && resultado.success === "preparada"
              ? [fato]
              : [],
          );
          const aceitos = preparacoes.flatMap(({ fato, resultado }) =>
            Result.isSuccess(resultado) && resultado.success === "aceita"
              ? [
                  {
                    estado: "ja_aceita" as const,
                    eventoId: fato.evento.id,
                    tipo,
                  },
                ]
              : [],
          );
          const registrarFalhas = Effect.forEach(
            preparacoes.flatMap(({ fato, resultado }) =>
              Result.isFailure(resultado)
                ? [{ fato, causa: resultado.failure }]
                : [],
            ),
            ({ fato, causa }) =>
              fato.registrarFalhaPreparacao(causa).pipe(
                Effect.timeout("10 seconds"),
                Effect.catchTag("TimeoutError", (erro) =>
                  Effect.fail(new FalhaRegistroDesfecho({ causa: erro })),
                ),
                Effect.result,
                Effect.map((registro) => ({
                  estado: "preparacao_falhou" as const,
                  eventoId: fato.evento.id,
                  tentativaPublicacaoId: fato.tentativaPublicacaoId,
                  tipo,
                  expiraEmProposto: expiraEm,
                  causa,
                  registro,
                })),
              ),
            { concurrency: "unbounded" },
          );
          if (prontos.length === 0)
            return [...aceitos, ...(yield* registrarFalhas)];
          const enviarProntos = Effect.gen(function* () {
            const agora = Date.now();
            const restante = prazo - agora;
            if (restante <= 0 || agora >= despertarEm + 25_000) {
              const expirados = yield* Effect.forEach(
                prontos,
                (fato) =>
                  fato.registrarDesfecho("prazo").pipe(
                    Effect.timeout("30 seconds"),
                    Effect.catchTag("TimeoutError", (causa) =>
                      Effect.fail(new FalhaRegistroDesfecho({ causa })),
                    ),
                    Effect.result,
                    Effect.map((registro) => ({
                      estado: "prazo_topico" as const,
                      eventoId: fato.evento.id,
                      tentativaPublicacaoId: fato.tentativaPublicacaoId,
                      tipo,
                      expiraEm,
                      registro,
                    })),
                  ),
                { concurrency: "unbounded" },
              );
              return expirados;
            }
            const publicacao = yield* publicador
              .publicarTopico(
                tipo,
                prontos.map((fato) => fato.evento),
              )
              .pipe(
                Effect.timeout(restante),
                Effect.catchTag("TimeoutError", (causa) =>
                  Effect.fail(new ErroPublicacao({ tipo, causa })),
                ),
                Effect.mapError(
                  (causa) =>
                    new FalhaPublicacaoTopico({
                      tipo,
                      eventos: prontos.map((fato) => fato.evento.id),
                      causa,
                    }),
                ),
                Effect.result,
              );
            const desfecho = Result.isFailure(publicacao)
              ? Cause.isTimeoutError(publicacao.failure.causa.causa)
                ? "prazo"
                : "falhou"
              : "aceita";
            const enviados = yield* Effect.forEach(
              prontos,
              (fato) =>
                fato.registrarDesfecho(desfecho).pipe(
                  Effect.timeout("30 seconds"),
                  Effect.catchTag("TimeoutError", (causa) =>
                    Effect.fail(new FalhaRegistroDesfecho({ causa })),
                  ),
                  Effect.result,
                  Effect.map((registro) => ({
                    estado: "publicado" as const,
                    eventoId: fato.evento.id,
                    tentativaPublicacaoId: fato.tentativaPublicacaoId,
                    tipo,
                    expiraEm,
                    publicacao,
                    registro,
                  })),
                ),
              { concurrency: "unbounded" },
            );
            return enviados;
          });
          const [enviados, falhas] = yield* Effect.all(
            [enviarProntos, registrarFalhas],
            { concurrency: "unbounded" },
          );
          return [...aceitos, ...falhas, ...enviados];
        }),
      { concurrency: "unbounded" },
    );
    return resultados.flat();
  });

export type DesfechoEvento = Effect.Success<
  ReturnType<typeof publicarEventosPosCommit>
>[number];

export type ReceptorDesfecho = (desfecho: DesfechoEvento) => void;
