import { usuarioIdSchema, type UsuarioId } from "@mind/contrato";
import { DurableObject } from "cloudflare:workers";
import { Effect } from "effect";

/** O envio do despertar para uma conexão aberta falhou. */
class FalhaDespertarConexao extends Error {
  constructor(cause: unknown) {
    super("Falha ao despertar conexão de Notificações", { cause });
  }
}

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
    const par = new WebSocketPair();
    const navegador = par[0];
    const interno = par[1];
    this.ctx.acceptWebSocket(interno, [usuario.data]);
    interno.serializeAttachment({ ultimoEntregue: null });
    return new Response(null, { status: 101, webSocket: navegador });
  }

  despertar(usuarioId: UsuarioId): void {
    Effect.runSync(
      Effect.validate(
        this.ctx.getWebSockets(usuarioId),
        (conexao) =>
          conexao.readyState !== WebSocket.OPEN
            ? Effect.void
            : Effect.try({
                try: () => conexao.send("novo"),
                catch: (cause) => new FalhaDespertarConexao(cause),
              }),
        { discard: true },
      ).pipe(
        Effect.mapError(
          (falhas) =>
            new AggregateError(falhas, "Falha em conexões de Notificações"),
        ),
      ),
    );
  }

  override webSocketMessage(
    conexao: WebSocket,
    mensagem: string | ArrayBuffer,
  ): void {
    if (typeof mensagem === "string" && /^\d+$/.test(mensagem))
      conexao.serializeAttachment({ ultimoEntregue: mensagem });
  }

  override webSocketClose(conexao: WebSocket): void {
    conexao.close(1000);
  }

  override webSocketError(conexao: WebSocket): void {
    conexao.close(1011, "Falha na conexão de notificações");
  }
}
