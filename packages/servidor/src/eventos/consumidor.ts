import {
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
  type AtorServico,
  type ContextoInicialServico,
  type ContextoServico,
  type EventoDominio,
  type EventoDominioId,
} from "@mind/contrato";
import { Data, Effect, Result } from "effect";
import { eq } from "drizzle-orm";

import { eventosSaida } from "../banco/schema";
import {
  ServicoBanco,
  type ContextoExecucaoBanco,
  type TransacaoComContexto,
} from "../banco/servico";

export class EventoInvalido extends Data.TaggedError("EventoInvalido")<{
  readonly causa: ErroEventoInvalido;
}> {}

export class FatoNaoConfirmado extends Data.TaggedError("FatoNaoConfirmado")<{
  readonly eventoId: EventoDominioId;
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
}> {}

const usuarioSistema = usuarioIdSchema.parse("sistema");

const congelarFato = (valor: object) => {
  for (const campo of Object.values(valor)) {
    if (typeof campo === "object" && campo !== null) congelarFato(campo);
  }
  Object.freeze(valor);
};

export type ExecutarComoServico = <A, E, R>(
  servico: AtorServico,
  executar: (autorizacao: {
    readonly contexto: ContextoInicialServico;
    readonly autenticar: (capacidade: object) => ContextoServico | null;
  }) => Effect.Effect<A, E, R>,
) => Effect.Effect<A, E, R>;

export const registrarRecebimentos = <E, R, EP, RP>(
  corpos: ReadonlyArray<unknown>,
  consumir: (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
    executarComoServico: ExecutarComoServico,
  ) => Effect.Effect<void, E, R>,
  aposCommit: (evento: EventoDominio) => Effect.Effect<void, EP, RP>,
) =>
  Effect.gen(function* () {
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
                return yield* new FatoNaoConfirmado({ eventoId: envelope.id });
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
              if (yield* transacao.registrarRecebimento(evento)) {
                let tentativaAtiva = true;
                const executarComoServico: ExecutarComoServico = (
                  servico,
                  executar,
                ) =>
                  Effect.suspend(() => {
                    let ativa = true;
                    const capacidade = {};
                    return Effect.suspend(() =>
                      executar({
                        contexto: { capacidadeServico: capacidade },
                        autenticar: (apresentada) =>
                          tentativaAtiva && ativa && apresentada === capacidade
                            ? { servico, fato: evento }
                            : null,
                      }),
                    ).pipe(
                      Effect.ensuring(
                        Effect.sync(() => {
                          ativa = false;
                        }),
                      ),
                    );
                  });
                yield* Effect.suspend(() =>
                  consumir(transacao, evento, executarComoServico),
                ).pipe(
                  Effect.ensuring(
                    Effect.sync(() => {
                      tentativaAtiva = false;
                    }),
                  ),
                );
              }
              return evento;
            }),
          )
          .pipe(
            Effect.mapError(
              (causa) => new FalhaRecebimento({ eventoId: envelope.id, causa }),
            ),
          );
        yield* aposCommit(evento).pipe(
          Effect.mapError(
            (causa) => new FalhaAposCommit({ eventoId: evento.id, causa }),
          ),
        );
      }).pipe(Effect.result),
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length > 0) return yield* new FalhaLoteRecebimentos({ falhas });
  });
