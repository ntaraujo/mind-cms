import {
  contrato,
  type ContextoAutenticado,
  type IngressoAoVivo,
  type EventoAoVivoId,
  type Notificacao,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type {
  TransacaoComContexto,
  criarServicoBanco,
} from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import {
  ajustarPreferencias,
  caixa,
  lerNotificacao,
  lerPreferencias,
  marcarLida,
  marcarTodas,
  registrarAparelho,
} from "./caixa";

export type ConfirmarPresencaNotificacao = (entrada: {
  readonly eventoId: EventoAoVivoId;
}) => Promise<IngressoAoVivo>;

export type AcompanharNotificacoes = (
  contexto: ContextoAutenticado,
  lastEventId: string | undefined,
  signal: AbortSignal | undefined,
) => AsyncIterableIterator<Notificacao>;

export const criarRotasNotificacoes = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  inscrever: ConfirmarPresencaNotificacao,
  acompanhar: AcompanharNotificacoes,
) => {
  const rodar = <A, E>(
    contexto: ContextoAutenticado,
    operar: (transacao: TransacaoComContexto) => Effect.Effect<A, E>,
  ) =>
    Effect.runPromise(
      Effect.scoped(
        abrirBanco.pipe(
          Effect.flatMap((banco) => banco.executar(contexto, operar)),
        ),
      ),
    );

  const rotas = contrato.notificacoes;
  return {
    registrarAparelho: autenticada(rotas.registrarAparelho).handler(
      ({ context, input }) =>
        rodar(context, (tx) => registrarAparelho(tx, context, input)),
    ),
    caixa: autenticada(rotas.caixa).handler(({ context }) =>
      rodar(context, (tx) => caixa(tx, context)),
    ),
    marcarLida: autenticada(rotas.marcarLida).handler(
      async ({ context, input, errors }) => {
        const notificada = await rodar(context, (tx) =>
          marcarLida(tx, context, input.notificacaoId, false),
        );
        if (notificada === undefined) throw errors.NAO_ENCONTRADO();
        return notificada;
      },
    ),
    marcarTodasLidas: autenticada(rotas.marcarTodasLidas).handler(
      ({ context }) => rodar(context, (tx) => marcarTodas(tx, context)),
    ),
    preferencias: autenticada(rotas.preferencias).handler(({ context }) =>
      rodar(context, (tx) => lerPreferencias(tx, context)),
    ),
    ajustarPreferencias: autenticada(rotas.ajustarPreferencias).handler(
      ({ context, input }) =>
        rodar(context, (tx) => ajustarPreferencias(tx, context, input)),
    ),
    acaoRapida: autenticada(rotas.acaoRapida).handler(
      async ({ context, input, errors }) => {
        const notificada = await rodar(context, (tx) =>
          lerNotificacao(tx, context, input.notificacaoId),
        );
        if (notificada === undefined) throw errors.NAO_ENCONTRADO();
        if (notificada.acaoRapida === null) {
          throw errors.CONFLITO({ message: "Esta notificação não tem ação" });
        }
        const entrada = { eventoId: notificada.acaoRapida.eventoId };
        try {
          const confirmar = Effect.tryPromise({
            try: () => inscrever(entrada),
            catch: (causa) =>
              causa instanceof Error
                ? causa
                : new Error("Falha na confirmação de presença", {
                    cause: causa,
                  }),
          });
          await Effect.runPromise(confirmar.pipe(Effect.timeout("30 seconds")));
        } catch (causa) {
          if (causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO") {
            throw errors.NAO_ENCONTRADO({ cause: causa });
          }
          if (causa instanceof ORPCError && causa.code === "CONFLITO") {
            throw errors.CONFLITO({ message: causa.message, cause: causa });
          }
          throw causa;
        }
        const lida = await rodar(context, (tx) =>
          marcarLida(tx, context, input.notificacaoId, true),
        );
        if (lida === undefined) throw errors.NAO_ENCONTRADO();
        return lida;
      },
    ),
    acompanhar: autenticada(rotas.acompanhar).handler(
      ({ context, lastEventId, signal }) =>
        acompanhar(context, lastEventId, signal),
    ),
  };
};
