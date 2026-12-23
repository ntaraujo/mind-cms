import {
  contrato,
  type ContextoAutenticado,
  type EventoAoVivoId,
  type IngressoAoVivo,
  type PreferenciasNotificacao,
} from "@mind/contrato";
import { AsyncIteratorClass, ORPCError } from "@orpc/server";
import { Cause, Data, Effect, Fiber, Pull, Queue, Stream } from "effect";
import type { criarDefinidores } from "../../src/rotas/contexto";
import type { RepositorioNotificacoes } from "./portas";
import type { criarFluxoNotificacoes } from "./tempo-real";

/** Confirmação de presença falhou sem erro do contrato (prazo, cancelamento, rede). */
export class FalhaConfirmacaoPresenca extends Data.TaggedError(
  "FalhaConfirmacaoPresenca",
)<{
  readonly cause: unknown;
}> {}

export interface DependenciasNotificacoes {
  readonly repositorio: RepositorioNotificacoes;
  readonly confirmarPresenca: (
    contexto: ContextoAutenticado,
    entrada: { readonly eventoId: EventoAoVivoId },
  ) => Effect.Effect<
    IngressoAoVivo,
    ORPCError<string, unknown> | FalhaConfirmacaoPresenca
  >;
  readonly acompanhar: ReturnType<typeof criarFluxoNotificacoes>;
}

/**
 * Fronteira com o oRPC, que exige um iterador assíncrono para o evento: o
 * fluxo roda numa fibra que enche uma fila de um item, e cada `next` só tira
 * da fila. Abandonar o iterador ou abortar a requisição interrompe a fibra,
 * que libera o que o fluxo abriu.
 */
const paraIteradorDeEventos = <A, E>(
  fluxo: Stream.Stream<A, E>,
  signal: AbortSignal | undefined,
) => {
  const fila = Effect.runSync(Queue.bounded<A, E | Cause.Done>(1));
  const produtor = Effect.runFork(
    Stream.runIntoQueue(fluxo, fila).pipe(Effect.ensuring(Queue.end(fila))),
    signal === undefined ? undefined : { signal },
  );
  return new AsyncIteratorClass<A, void, void>(
    () =>
      Effect.runPromise(
        Queue.take(fila).pipe(
          Effect.map((value): IteratorResult<A, void> => ({
            done: false,
            value,
          })),
          Pull.catchDone(() =>
            Effect.succeed<IteratorResult<A, void>>({
              done: true,
              value: undefined,
            }),
          ),
        ),
      ),
    () => Effect.runPromise(Fiber.interrupt(produtor)),
  );
};

const projetarPreferencias = ({
  evento,
  lembrete_reflexao,
  prioridade,
}: PreferenciasNotificacao) => ({ evento, lembrete_reflexao, prioridade });

export const criarRotasNotificacoes = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  { repositorio, confirmarPresenca, acompanhar }: DependenciasNotificacoes,
) => {
  const rodar = <A, E>(
    efeito: Effect.Effect<A, E>,
    signal: AbortSignal | undefined,
  ) => Effect.runPromise(efeito, signal === undefined ? undefined : { signal });
  const comPrazo = <A, E>(efeito: Effect.Effect<A, E>) =>
    efeito.pipe(Effect.timeout("30 seconds"));
  const encontrada = <A, E, F>(
    efeito: Effect.Effect<A | null, E>,
    ausente: () => F,
  ) =>
    Effect.flatMap(efeito, (valor) =>
      valor === null ? Effect.fail(ausente()) : Effect.succeed(valor),
    );
  return {
    registrarAparelho: autenticada(
      contrato.notificacoes.registrarAparelho,
    ).handler(({ context, input, signal }) =>
      rodar(
        comPrazo(repositorio.registrarAparelho(context, input)).pipe(
          Effect.map((aparelhoId) => ({ aparelhoId })),
        ),
        signal,
      ),
    ),
    caixa: autenticada(contrato.notificacoes.caixa).handler(
      ({ context, input, signal }) =>
        rodar(comPrazo(repositorio.caixa(context, input)), signal),
    ),
    marcarLida: autenticada(contrato.notificacoes.marcarLida).handler(
      ({ context, input, errors, signal }) =>
        rodar(
          encontrada(
            comPrazo(
              repositorio.marcarLida(
                context,
                input.notificacaoId,
                "marcarLida",
              ),
            ),
            () => errors.NAO_ENCONTRADO(),
          ),
          signal,
        ),
    ),
    marcarTodasLidas: autenticada(
      contrato.notificacoes.marcarTodasLidas,
    ).handler(({ context, signal }) =>
      rodar(
        comPrazo(repositorio.marcarTodasLidas(context)).pipe(
          Effect.map(({ naoLidas }) => ({ naoLidas })),
        ),
        signal,
      ),
    ),
    preferencias: autenticada(contrato.notificacoes.preferencias).handler(
      ({ context, signal }) =>
        rodar(
          comPrazo(repositorio.preferencias(context)).pipe(
            Effect.map(projetarPreferencias),
          ),
          signal,
        ),
    ),
    ajustarPreferencias: autenticada(
      contrato.notificacoes.ajustarPreferencias,
    ).handler(({ context, input, signal }) =>
      rodar(
        comPrazo(repositorio.ajustarPreferencias(context, input)).pipe(
          Effect.map(projetarPreferencias),
        ),
        signal,
      ),
    ),
    acaoRapida: autenticada(contrato.notificacoes.acaoRapida).handler(
      ({ context, input, errors, signal }) =>
        rodar(
          Effect.gen(function* () {
            const notificacao = yield* encontrada(
              comPrazo(repositorio.ler(context, input.notificacaoId)),
              () => errors.NAO_ENCONTRADO(),
            );
            if (notificacao.acaoOriginal === null) {
              return yield* Effect.fail(
                errors.CONFLITO({ message: "Esta notificação não tem ação" }),
              );
            }
            if (!notificacao.concluida) {
              const { eventoId } = notificacao.acaoOriginal;
              // Prazo de 30 s: ao vencer, a chamada é cancelada pelo sinal e
              // a confirmação falha por prazo.
              yield* comPrazo(
                confirmarPresenca(context, { eventoId }).pipe(
                  Effect.mapError((causa) => {
                    if (!(causa instanceof ORPCError)) return causa;
                    if (causa.code === "NAO_ENCONTRADO")
                      return errors.NAO_ENCONTRADO({ cause: causa });
                    if (causa.code === "CONFLITO")
                      return errors.CONFLITO({
                        cause: causa,
                        message: causa.message,
                      });
                    return causa;
                  }),
                ),
              );
            }
            return yield* encontrada(
              comPrazo(
                repositorio.marcarLida(
                  context,
                  input.notificacaoId,
                  "acaoRapida",
                ),
              ),
              () => errors.NAO_ENCONTRADO(),
            );
          }),
          signal,
        ),
    ),
    acompanhar: autenticada(contrato.notificacoes.acompanhar).handler(
      ({ context, input, signal }) =>
        paraIteradorDeEventos(acompanhar(context, input.cursor), signal),
    ),
  };
};
