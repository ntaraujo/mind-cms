import { Effect, Redacted } from "effect";
import type { EnviarWebhook, RequisicaoWebhook } from "./entrega";

export type ChaveDoDestino = (
  destino: Pick<RequisicaoWebhook, "empresaId" | "url">,
) => Effect.Effect<Redacted.Redacted<Uint8Array<ArrayBuffer>>, Error>;

export const criarEnvioWebhook =
  (
    resolverChave: ChaveDoDestino,
    transmitir: (pedido: Request) => Promise<Response>,
  ): EnviarWebhook =>
  ({ empresaId, url, corpo, eventoId }) =>
    Effect.gen(function* () {
      // A resolução também delimita os destinos autorizados a sair do Worker.
      const segredo = yield* resolverChave({ empresaId, url });
      return yield* Effect.tryPromise({
        try: async () => {
          const chave = await crypto.subtle.importKey(
            "raw",
            Redacted.value(segredo),
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"],
          );
          const bytes = new TextEncoder().encode(corpo);
          const mac = await crypto.subtle.sign("HMAC", chave, bytes);
          const assinatura = Array.from(new Uint8Array(mac), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
          const resposta = await transmitir(
            new Request(url, {
              method: "POST",
              redirect: "error",
              signal: AbortSignal.timeout(10_000),
              headers: {
                "content-type": "application/json",
                "x-mind-evento-id": eventoId,
                "x-mind-assinatura": `sha256=${assinatura}`,
              },
              body: bytes,
            }),
          );
          await resposta.body?.cancel();
          return resposta.status;
        },
        catch: (causa) =>
          new Error("Falha na entrega assinada de webhook", { cause: causa }),
      });
    });
