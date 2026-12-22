import { Cause, Data, Effect, Redacted } from "effect";
import type { EnviarWebhook } from "./entrega";
import type { ProtecaoWebhook } from "./segredo";

export class FalhaAssinaturaWebhook extends Data.TaggedError(
  "FalhaAssinaturaWebhook",
)<{
  readonly etapa: "importar_chave" | "assinar" | "preparar_requisicao";
  readonly cause: unknown;
}> {}

export class FalhaTransporteWebhook extends Data.TaggedError(
  "FalhaTransporteWebhook",
)<{ readonly cause: unknown }> {}

export class FalhaLiberacaoRespostaWebhook extends Data.TaggedError(
  "FalhaLiberacaoRespostaWebhook",
)<{ readonly codigoResposta: number; readonly cause: unknown }> {}

/** O envio pelo fetch do Worker, a fronteira com a rede. */
export const transmitirPorFetch = (pedido: Request) =>
  Effect.tryPromise({
    try: () => fetch(pedido),
    catch: (causa) => new FalhaTransporteWebhook({ cause: causa }),
  });

export const criarEnvioWebhook =
  (
    abrirSegredo: ProtecaoWebhook["abrir"],
    transmitir: (
      pedido: Request,
    ) => Effect.Effect<Response, FalhaTransporteWebhook>,
  ): EnviarWebhook =>
  ({
    empresaId,
    destinoId,
    url,
    segredoProtegido,
    corpo,
    eventoId,
    enviarAte,
  }) =>
    Effect.gen(function* () {
      const segredo = yield* abrirSegredo(
        { empresaId, destinoId, url },
        segredoProtegido,
      );
      const material = Redacted.value(segredo);
      const chave = yield* Effect.tryPromise({
        try: () =>
          crypto.subtle.importKey(
            "raw",
            material,
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"],
          ),
        catch: (causa) =>
          new FalhaAssinaturaWebhook({ etapa: "importar_chave", cause: causa }),
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            material.fill(0);
          }),
        ),
      );
      const bytes = new TextEncoder().encode(corpo);
      const mac = yield* Effect.tryPromise({
        try: () => crypto.subtle.sign("HMAC", chave, bytes),
        catch: (causa) =>
          new FalhaAssinaturaWebhook({ etapa: "assinar", cause: causa }),
      });
      const assinatura = Array.from(new Uint8Array(mac), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const restante = enviarAte - Date.now();
      if (restante <= 0)
        return yield* Effect.fail(
          new FalhaTransporteWebhook({
            cause: new DOMException("Prazo de envio esgotado", "TimeoutError"),
          }),
        );
      const pedido = yield* Effect.try({
        try: () =>
          new Request(url, {
            method: "POST",
            redirect: "error",
            credentials: "omit",
            signal: AbortSignal.timeout(Math.min(restante, 10_000)),
            headers: {
              "content-type": "application/json",
              "x-mind-evento-id": eventoId,
              "x-mind-assinatura": `sha256=${assinatura}`,
            },
            body: bytes,
          }),
        catch: (causa) =>
          new FalhaAssinaturaWebhook({
            etapa: "preparar_requisicao",
            cause: causa,
          }),
      });
      const resposta = yield* transmitir(pedido);
      const corpoResposta = resposta.body;
      const cancelarCorpo: Effect.Effect<void, FalhaLiberacaoRespostaWebhook> =
        corpoResposta === null
          ? Effect.void
          : Effect.tryPromise({
              try: () => corpoResposta.cancel(),
              catch: (causa) =>
                new FalhaLiberacaoRespostaWebhook({
                  codigoResposta: resposta.status,
                  cause: causa,
                }),
            });
      const liberar = cancelarCorpo.pipe(
        Effect.timeout("5 seconds"),
        Effect.mapError((causa) =>
          Cause.isTimeoutError(causa)
            ? new FalhaLiberacaoRespostaWebhook({
                codigoResposta: resposta.status,
                cause: causa,
              })
            : causa,
        ),
      );
      return { codigoResposta: resposta.status, liberar };
    });
