import {
  contrato,
  type ContextoAutenticado,
  type EventoAoVivoId,
  type IngressoAoVivo,
  type Notificacao,
  type NotificacaoId,
} from "@mind/contrato";
import { implement, ORPCError } from "@orpc/server";
import { Data, Effect } from "effect";
import {
  exigirSessao,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import type { RepositorioNotificacoes } from "./portas";

/** Confirmação de presença falhou sem erro do contrato (prazo, cancelamento, rede). */
class FalhaConfirmacaoPresenca extends Data.TaggedError(
  "FalhaConfirmacaoPresenca",
)<{
  readonly cause: unknown;
}> {}

export interface DependenciasNotificacoes {
  readonly repositorio: RepositorioNotificacoes;
  readonly confirmarPresenca: (
    contexto: ContextoAutenticado,
    entrada: { readonly eventoId: EventoAoVivoId },
    signal: AbortSignal,
  ) => Promise<IngressoAoVivo>;
  readonly acompanhar: (
    contexto: ContextoAutenticado,
    cursor: NotificacaoId | null,
    signal: AbortSignal | undefined,
  ) => AsyncGenerator<Notificacao, void, void>;
}

export const criarRotasNotificacoes = (
  resolver: ResolvedorContextos,
  { repositorio, confirmarPresenca, acompanhar }: DependenciasNotificacoes,
) => {
  const base = implement(contrato.notificacoes).$context<
    Record<never, never>
  >();
  const autenticada = base.use(exigirSessao(resolver));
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
    registrarAparelho: autenticada.registrarAparelho.handler(
      ({ context, input, signal }) =>
        rodar(
          comPrazo(repositorio.registrarAparelho(context, input)).pipe(
            Effect.map((aparelhoId) => ({ aparelhoId })),
          ),
          signal,
        ),
    ),
    caixa: autenticada.caixa.handler(({ context, input, signal }) =>
      rodar(comPrazo(repositorio.caixa(context, input)), signal),
    ),
    marcarLida: autenticada.marcarLida.handler(
      ({ context, input, errors, signal }) =>
        rodar(
          encontrada(
            comPrazo(
              repositorio.marcarLida(context, input.notificacaoId, false),
            ),
            () => errors.NAO_ENCONTRADO(),
          ),
          signal,
        ),
    ),
    marcarTodasLidas: autenticada.marcarTodasLidas.handler(
      ({ context, signal }) =>
        rodar(comPrazo(repositorio.marcarTodasLidas(context)), signal),
    ),
    preferencias: autenticada.preferencias.handler(({ context, signal }) =>
      rodar(comPrazo(repositorio.preferencias(context)), signal),
    ),
    ajustarPreferencias: autenticada.ajustarPreferencias.handler(
      ({ context, input, signal }) =>
        rodar(
          comPrazo(repositorio.ajustarPreferencias(context, input)),
          signal,
        ),
    ),
    acaoRapida: autenticada.acaoRapida.handler(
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
                Effect.tryPromise({
                  try: (sinal) =>
                    confirmarPresenca(context, { eventoId }, sinal),
                  catch: (causa) => {
                    if (!(causa instanceof ORPCError))
                      return new FalhaConfirmacaoPresenca({ cause: causa });
                    if (causa.code === "NAO_ENCONTRADO")
                      return errors.NAO_ENCONTRADO({ cause: causa });
                    if (causa.code === "CONFLITO")
                      return errors.CONFLITO({
                        cause: causa,
                        message: causa.message,
                      });
                    return causa;
                  },
                }),
              );
            }
            return yield* encontrada(
              comPrazo(
                repositorio.marcarLida(context, input.notificacaoId, true),
              ),
              () => errors.NAO_ENCONTRADO(),
            );
          }),
          signal,
        ),
    ),
    acompanhar: autenticada.acompanhar.handler(({ context, input, signal }) =>
      acompanhar(context, input.cursor, signal),
    ),
  };
};
