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
import type { ResolvedorContextos } from "../../src/rotas/contexto";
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
  const autenticada = base.use(async ({ next, errors }) => {
    const contexto = await resolver.autenticado();
    if (contexto === null) throw errors.NAO_AUTENTICADO();
    return next({ context: contexto });
  });
  return {
    registrarAparelho: autenticada.registrarAparelho.handler(
      async ({ context, input, signal }) => ({
        aparelhoId: await Effect.runPromise(
          repositorio
            .registrarAparelho(context, input)
            .pipe(Effect.timeout("30 seconds")),
          signal === undefined ? undefined : { signal },
        ),
      }),
    ),
    caixa: autenticada.caixa.handler(({ context, input, signal }) =>
      Effect.runPromise(
        repositorio.caixa(context, input).pipe(Effect.timeout("30 seconds")),
        signal === undefined ? undefined : { signal },
      ),
    ),
    marcarLida: autenticada.marcarLida.handler(
      async ({ context, input, errors, signal }) => {
        const notificacao = await Effect.runPromise(
          repositorio
            .marcarLida(context, input.notificacaoId, false)
            .pipe(Effect.timeout("30 seconds")),
          signal === undefined ? undefined : { signal },
        );
        if (notificacao === null) throw errors.NAO_ENCONTRADO();
        return notificacao;
      },
    ),
    marcarTodasLidas: autenticada.marcarTodasLidas.handler(
      ({ context, signal }) =>
        Effect.runPromise(
          repositorio
            .marcarTodasLidas(context)
            .pipe(Effect.timeout("30 seconds")),
          signal === undefined ? undefined : { signal },
        ),
    ),
    preferencias: autenticada.preferencias.handler(({ context, signal }) =>
      Effect.runPromise(
        repositorio.preferencias(context).pipe(Effect.timeout("30 seconds")),
        signal === undefined ? undefined : { signal },
      ),
    ),
    ajustarPreferencias: autenticada.ajustarPreferencias.handler(
      ({ context, input, signal }) =>
        Effect.runPromise(
          repositorio
            .ajustarPreferencias(context, input)
            .pipe(Effect.timeout("30 seconds")),
          signal === undefined ? undefined : { signal },
        ),
    ),
    acaoRapida: autenticada.acaoRapida.handler(
      async ({ context, input, errors, signal }) => {
        const notificacao = await Effect.runPromise(
          repositorio
            .ler(context, input.notificacaoId)
            .pipe(Effect.timeout("30 seconds")),
          signal === undefined ? undefined : { signal },
        );
        if (notificacao === null) throw errors.NAO_ENCONTRADO();
        if (notificacao.acaoOriginal === null)
          throw errors.CONFLITO({ message: "Esta notificação não tem ação" });
        if (!notificacao.concluida) {
          const controle = new AbortController();
          const cancelar = () => controle.abort(signal?.reason);
          signal?.addEventListener("abort", cancelar, { once: true });
          if (signal?.aborted === true) cancelar();
          const prazo = new Error("Prazo da confirmação de presença excedido");
          let temporizador: ReturnType<typeof setTimeout> | null = null;
          const { eventoId } = notificacao.acaoOriginal;
          await Effect.runPromise(
            Effect.tryPromise({
              try: () =>
                Promise.race([
                  confirmarPresenca(context, { eventoId }, controle.signal),
                  new Promise<never>((_, rejeitar) => {
                    temporizador = setTimeout(() => {
                      rejeitar(prazo);
                      controle.abort(prazo);
                    }, 30_000);
                  }),
                ]),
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
            }).pipe(
              Effect.ensuring(
                Effect.sync(() => {
                  signal?.removeEventListener("abort", cancelar);
                  if (temporizador !== null) clearTimeout(temporizador);
                }),
              ),
            ),
          );
        }
        const lida = await Effect.runPromise(
          repositorio
            .marcarLida(context, input.notificacaoId, true)
            .pipe(Effect.timeout("30 seconds")),
          signal === undefined ? undefined : { signal },
        );
        if (lida === null) throw errors.NAO_ENCONTRADO();
        return lida;
      },
    ),
    acompanhar: autenticada.acompanhar.handler(({ context, input, signal }) =>
      acompanhar(context, input.cursor, signal),
    ),
  };
};
