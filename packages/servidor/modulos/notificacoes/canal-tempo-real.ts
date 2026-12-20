import { usuarioIdSchema, type UsuarioId } from "@mind/contrato";
import { DurableObject } from "cloudflare:workers";

const despertar = "novo";
export const cabecalhoUsuarioCanalNotificacoes = "x-mind-usuario-canal";
export const enderecoCanalNotificacoes = "http://notificacoes/tempo-real";

export class NotificacoesDaEmpresa extends DurableObject {
  override fetch(request: Request): Response {
    if (request.headers.get("upgrade") !== "websocket")
      return new Response(null, { status: 426 });
    const usuario = usuarioIdSchema.safeParse(
      request.headers.get(cabecalhoUsuarioCanalNotificacoes),
    );
    if (!usuario.success) return new Response(null, { status: 403 });
    const usuarioId = usuario.data;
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
