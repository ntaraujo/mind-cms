import {
  notificacaoIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type UsuarioId,
} from "@mind/contrato";
import { withEventMeta, ORPCError } from "@orpc/server";
import { DurableObject } from "cloudflare:workers";
import { Effect } from "effect";
import { and, eq } from "drizzle-orm";

import type {
  criarServicoBanco,
  TransacaoComContexto,
} from "../../src/banco/servico";
import {
  listarDepois,
  mesmoDono,
  montarNotificacao,
  ultimaSequencia,
} from "./caixa";
import type { AcompanharNotificacoes } from "./rotas";
import { notificacoesEnviadas } from "./schema";

const prazoConexaoMs = 10 * 60 * 1000;
const despertar = "novo";

export class NotificacoesDaEmpresa extends DurableObject {
  abrir(usuarioId: UsuarioId): Response {
    const par = new WebSocketPair();
    const navegador = par[0];
    const interno = par[1];
    this.ctx.acceptWebSocket(interno, [usuarioId]);
    interno.serializeAttachment({ ultimoEntregue: null });
    return new Response(null, { status: 101, webSocket: navegador });
  }

  despertar(usuarioId: UsuarioId): void {
    const falhas: Error[] = [];
    for (const conexao of this.ctx.getWebSockets(usuarioId)) {
      if (conexao.readyState !== WebSocket.OPEN) continue;
      try {
        conexao.send(despertar);
      } catch (cause) {
        falhas.push(
          new Error("Falha ao despertar uma conexão de Notificações", {
            cause,
          }),
        );
      }
    }
    if (falhas.length > 0)
      throw new AggregateError(falhas, "Falha em conexões de Notificações");
  }

  override webSocketMessage(
    conexao: WebSocket,
    mensagem: string | ArrayBuffer,
  ): void {
    if (typeof mensagem === "string" && /^\d+$/.test(mensagem)) {
      conexao.serializeAttachment({ ultimoEntregue: mensagem });
    }
  }

  override webSocketClose(conexao: WebSocket): void {
    conexao.close(1000);
  }

  override webSocketError(conexao: WebSocket): void {
    conexao.close(1011, "Falha na conexão de notificações");
  }
}

const resolverCursor = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  ultimoId: string | undefined,
) => {
  if (ultimoId === undefined)
    return ultimaSequencia(tx, contexto).pipe(
      Effect.map((atual) => (atual === undefined ? 0n : atual)),
    );
  return Effect.gen(function* () {
    const id = notificacaoIdSchema.safeParse(ultimoId);
    if (!id.success)
      return yield* Effect.fail(
        new ORPCError("ENTRADA_INVALIDA", { status: 400, cause: id.error }),
      );
    const [cursor] = yield* tx.consultas
      .select({ sequencia: notificacoesEnviadas.sequencia })
      .from(notificacoesEnviadas)
      .where(and(mesmoDono(contexto), eq(notificacoesEnviadas.id, id.data)));
    if (cursor === undefined) {
      return yield* Effect.fail(
        new ORPCError("ENTRADA_INVALIDA", {
          status: 400,
          message: "Cursor de notificação inválido para esta sessão",
        }),
      );
    }
    return cursor.sequencia;
  });
};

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
): AcompanharNotificacoes =>
  async function* (contexto, ultimoId, signal) {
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
    // Fixe o limite antes de conectar e leia logo após aceitar. Se houver commit
    // entre esses passos, a leitura inicial o entrega sem depender do despertar.
    let cursor = await consultar((tx) =>
      resolverCursor(tx, contexto, ultimoId),
    );
    const resposta = await Effect.runPromise(
      Effect.tryPromise({
        try: () =>
          namespace.getByName(contexto.empresaId).abrir(contexto.usuarioId),
        catch: (cause) =>
          new Error("Falha na conexão de Notificações", { cause }),
      }).pipe(Effect.timeout("30 seconds")),
    );
    const socket = resposta.webSocket;
    if (socket === null) throw new Error("Durable Object não abriu WebSocket");
    let terminou = false;
    let houveMudanca = true;
    let resolver: (() => void) | null = null;
    const acordar = () => {
      houveMudanca = true;
      if (resolver !== null) resolver();
    };
    const terminar = () => {
      terminou = true;
      if (resolver !== null) resolver();
    };
    let falhou = false;
    const erro = () => {
      falhou = true;
      terminar();
    };
    socket.addEventListener("message", acordar);
    socket.addEventListener("close", terminar);
    socket.addEventListener("error", erro);
    signal?.addEventListener("abort", terminar, { once: true });
    if (cancelado()) terminar();
    const temporizador = setTimeout(terminar, prazoConexaoMs);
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
        const ateAgora = await consultar((tx) =>
          listarDepois(tx, contexto, cursor),
        );
        for (const linha of ateAgora) {
          if (terminou) return;
          const item = montarNotificacao(linha);
          yield withEventMeta(item, { id: item.id });
          cursor = linha.sequencia;
          if (socket.readyState === WebSocket.OPEN) socket.send(String(cursor));
        }
      }
      if (falhou)
        throw new Error("WebSocket de Notificações encerrou com erro");
    } finally {
      clearTimeout(temporizador);
      signal?.removeEventListener("abort", terminar);
      socket.removeEventListener("message", acordar);
      socket.removeEventListener("close", terminar);
      socket.removeEventListener("error", erro);
      if (socket.readyState === WebSocket.OPEN)
        socket.close(1000, "Fluxo encerrado");
    }
  };
