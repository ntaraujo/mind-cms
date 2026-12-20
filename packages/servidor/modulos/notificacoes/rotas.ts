import {
  contrato,
  type ContextoAutenticado,
  type EventoAoVivoId,
  type IngressoAoVivo,
  type Notificacao,
  type NotificacaoId,
} from "@mind/contrato";
import { implement, ORPCError } from "@orpc/server";
import { Effect } from "effect";
import type { ResolvedorContextos } from "../../src/rotas/contexto";
import type { RepositorioNotificacoes } from "./portas";

export interface DependenciasNotificacoes {
  readonly repositorio: RepositorioNotificacoes;
  readonly confirmarPresenca: (
    contexto: ContextoAutenticado,
    entrada: { readonly eventoId: EventoAoVivoId },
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
      async ({ context, input }) => ({
        aparelhoId: await Effect.runPromise(
          repositorio.registrarAparelho(context, input),
        ),
      }),
    ),
    caixa: autenticada.caixa.handler(({ context }) =>
      Effect.runPromise(repositorio.caixa(context)),
    ),
    marcarLida: autenticada.marcarLida.handler(
      async ({ context, input, errors }) => {
        const notificacao = await Effect.runPromise(
          repositorio.marcarLida(context, input.notificacaoId, false),
        );
        if (notificacao === null) throw errors.NAO_ENCONTRADO();
        return notificacao;
      },
    ),
    marcarTodasLidas: autenticada.marcarTodasLidas.handler(({ context }) =>
      Effect.runPromise(repositorio.marcarTodasLidas(context)),
    ),
    preferencias: autenticada.preferencias.handler(({ context }) =>
      Effect.runPromise(repositorio.preferencias(context)),
    ),
    ajustarPreferencias: autenticada.ajustarPreferencias.handler(
      ({ context, input }) =>
        Effect.runPromise(repositorio.ajustarPreferencias(context, input)),
    ),
    acaoRapida: autenticada.acaoRapida.handler(
      async ({ context, input, errors }) => {
        const notificacao = await Effect.runPromise(
          repositorio.ler(context, input.notificacaoId),
        );
        if (notificacao === null) throw errors.NAO_ENCONTRADO();
        if (notificacao.acaoOriginal === null)
          throw errors.CONFLITO({ message: "Esta notificação não tem ação" });
        if (!notificacao.concluida) {
          try {
            await confirmarPresenca(context, {
              eventoId: notificacao.acaoOriginal.eventoId,
            });
          } catch (causa) {
            if (causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO")
              throw errors.NAO_ENCONTRADO({ cause: causa });
            if (causa instanceof ORPCError && causa.code === "CONFLITO")
              throw errors.CONFLITO({ cause: causa, message: causa.message });
            throw causa;
          }
        }
        const lida = await Effect.runPromise(
          repositorio.marcarLida(context, input.notificacaoId, true),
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
