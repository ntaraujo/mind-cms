import {
  notificacaoIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError, withEventMeta } from "@orpc/server";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { Effect } from "effect";
import type {
  criarServicoBanco,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { campos, doDono, montar } from "./repositorio";
import { notificacoesEnviadas } from "./schema";
import {
  cabecalhoUsuarioCanalNotificacoes,
  enderecoCanalNotificacoes,
  type NotificacoesDaEmpresa,
} from "./canal-tempo-real";

const resolverCursor = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  ultimoId: string | undefined,
) =>
  Effect.gen(function* () {
    if (ultimoId === undefined) {
      const [ultima] = yield* tx.consultas
        .select({ sequencia: notificacoesEnviadas.sequencia })
        .from(notificacoesEnviadas)
        .where(doDono(contexto))
        .orderBy(desc(notificacoesEnviadas.sequencia))
        .limit(1);
      return ultima === undefined ? 0n : ultima.sequencia;
    }
    const id = notificacaoIdSchema.safeParse(ultimoId);
    if (!id.success)
      return yield* Effect.fail(
        new ORPCError("ENTRADA_INVALIDA", { status: 400, cause: id.error }),
      );
    const [cursor] = yield* tx.consultas
      .select({ sequencia: notificacoesEnviadas.sequencia })
      .from(notificacoesEnviadas)
      .where(and(doDono(contexto), eq(notificacoesEnviadas.id, id.data)));
    if (cursor === undefined)
      return yield* Effect.fail(
        new ORPCError("ENTRADA_INVALIDA", {
          status: 400,
          message: "Cursor de notificação inválido para esta sessão",
        }),
      );
    return cursor.sequencia;
  });

export const acordarNotificacoes = (
  namespace: DurableObjectNamespace<NotificacoesDaEmpresa>,
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
) =>
  Effect.tryPromise({
    try: () => namespace.getByName(empresaId).despertar(usuarioId),
    catch: (cause) =>
      new Error("Falha no despertar de Notificações", { cause }),
  }).pipe(Effect.timeout("30 seconds"));

export const criarFluxoNotificacoes = (
  namespace: DurableObjectNamespace<NotificacoesDaEmpresa>,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
) =>
  async function* (
    contexto: ContextoAutenticado,
    ultimoId: string | undefined,
    signal: AbortSignal | undefined,
  ) {
    const cancelado = () => signal?.aborted === true;
    if (cancelado()) return;
    const consultar = <A, E>(
      corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
    ) =>
      Effect.runPromise(
        Effect.scoped(
          abrirBanco.pipe(
            Effect.flatMap((banco) => banco.executar(contexto, corpo)),
            Effect.timeout("30 seconds"),
          ),
        ),
      );
    let cursor = await consultar((tx) =>
      resolverCursor(tx, contexto, ultimoId),
    );
    const resposta = await Effect.runPromise(
      Effect.tryPromise({
        try: () =>
          namespace
            .getByName(contexto.empresaId)
            .fetch(enderecoCanalNotificacoes, {
              headers: {
                upgrade: "websocket",
                [cabecalhoUsuarioCanalNotificacoes]: contexto.usuarioId,
              },
            }),
        catch: (cause) =>
          new Error("Falha na conexão de Notificações", { cause }),
      }).pipe(Effect.timeout("30 seconds")),
    );
    const socket = resposta.webSocket;
    if (socket === null) throw new Error("Durable Object não abriu WebSocket");
    let terminou = false;
    let houveMudanca = true;
    let resolver: (() => void) | null = null;
    let falha: Error | null = null;
    let prazoVencido = false;
    const acordar = () => {
      houveMudanca = true;
      if (resolver !== null) resolver();
    };
    const terminar = () => {
      terminou = true;
      if (resolver !== null) resolver();
    };
    const fechado = (causa: CloseEvent) => {
      if (terminou) return;
      falha = new Error("WebSocket de Notificações encerrado inesperadamente", {
        cause: causa,
      });
      terminar();
    };
    const erro = (causa: Event) => {
      if (terminou) return;
      falha = new Error("WebSocket de Notificações encerrou com erro", {
        cause: causa,
      });
      terminar();
    };
    socket.addEventListener("message", acordar);
    socket.addEventListener("close", fechado);
    socket.addEventListener("error", erro);
    signal?.addEventListener("abort", terminar, { once: true });
    if (cancelado()) terminar();
    const temporizador = setTimeout(
      () => {
        prazoVencido = true;
        terminar();
      },
      10 * 60 * 1000,
    );
    try {
      socket.accept();
      while (!terminou) {
        if (!houveMudanca) {
          await new Promise<void>((retomar) => {
            resolver = retomar;
          });
          resolver = null;
          continue;
        }
        houveMudanca = false;
        const itens = await consultar((tx) =>
          tx.consultas
            .select({ sequencia: notificacoesEnviadas.sequencia, ...campos })
            .from(notificacoesEnviadas)
            .where(
              and(doDono(contexto), gt(notificacoesEnviadas.sequencia, cursor)),
            )
            .orderBy(asc(notificacoesEnviadas.sequencia)),
        );
        for (const linha of itens) {
          if (terminou) return;
          const item = montar(linha);
          yield withEventMeta(item, { id: item.id });
          cursor = linha.sequencia;
          if (socket.readyState === WebSocket.OPEN) socket.send(String(cursor));
        }
      }
      if (falha !== null) throw falha;
      if (prazoVencido)
        throw new Error("Prazo da conexão de Notificações excedido");
    } finally {
      clearTimeout(temporizador);
      signal?.removeEventListener("abort", terminar);
      socket.removeEventListener("message", acordar);
      socket.removeEventListener("close", fechado);
      socket.removeEventListener("error", erro);
      if (socket.readyState === WebSocket.OPEN)
        socket.close(1000, "Fluxo encerrado");
    }
  };
