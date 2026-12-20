import { Effect, Redacted } from "effect";
import type { EnviarWebhook } from "./entrega";
import type { ProtecaoWebhook } from "./segredo";

export const criarEnvioWebhook =
  (
    abrirSegredo: ProtecaoWebhook["abrir"],
    transmitir: (pedido: Request) => Promise<Response>,
  ): EnviarWebhook =>
  ({ empresaId, destinoId, url, segredoProtegido, corpo, eventoId }) =>
    Effect.gen(function* () {
      const segredo = yield* abrirSegredo(
        { empresaId, destinoId, url },
        segredoProtegido,
      );
      return yield* Effect.tryPromise({
        try: async () => {
          const material = Redacted.value(segredo);
          const chave = await crypto.subtle
            .importKey(
              "raw",
              material,
              { name: "HMAC", hash: "SHA-256" },
              false,
              ["sign"],
            )
            .finally(() => material.fill(0));
          const bytes = new TextEncoder().encode(corpo);
          const mac = await crypto.subtle.sign("HMAC", chave, bytes);
          const assinatura = Array.from(new Uint8Array(mac), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
          const resposta = await transmitir(
            new Request(url, {
              method: "POST",
              redirect: "error",
              credentials: "omit",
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
