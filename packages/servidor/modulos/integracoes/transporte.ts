import { Cause, Effect, Redacted } from "effect";
import type { EnviarWebhook } from "./entrega";
import type { ProtecaoWebhook } from "./segredo";

export class FalhaAssinaturaWebhook extends Error {
  readonly _tag = "FalhaAssinaturaWebhook";
  constructor(
    readonly etapa: "importar_chave" | "assinar" | "preparar_requisicao",
    options: ErrorOptions,
  ) {
    super("Falha ao preparar webhook assinado", options);
  }
}
export class FalhaTransporteWebhook extends Error {
  readonly _tag = "FalhaTransporteWebhook";
}

export class FalhaLiberacaoRespostaWebhook extends Error {
  readonly _tag = "FalhaLiberacaoRespostaWebhook";
  constructor(
    readonly codigoResposta: number,
    options: ErrorOptions,
  ) {
    super("Falha ao liberar o corpo da resposta de webhook", options);
  }
}

/** O envio pelo fetch do Worker, a fronteira com a rede. */
export const transmitirPorFetch = (pedido: Request) =>
  Effect.tryPromise({
    try: () => fetch(pedido),
    catch: (causa) =>
      new FalhaTransporteWebhook("Falha no transporte de webhook", {
        cause: causa,
      }),
  });

export const criarEnvioWebhook =
  (
    abrirSegredo: ProtecaoWebhook["abrir"],
    transmitir: (
      pedido: Request,
    ) => Effect.Effect<Response, FalhaTransporteWebhook>,
  ): EnviarWebhook =>
  ({ empresaId, destinoId, url, segredoProtegido, corpo, eventoId, enviarAte }) =>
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
          new FalhaAssinaturaWebhook("importar_chave", { cause: causa }),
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
          new FalhaAssinaturaWebhook("assinar", { cause: causa }),
      });
      const assinatura = Array.from(new Uint8Array(mac), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const restante = enviarAte - Date.now();
      if (restante <= 0)
        return yield* Effect.fail(
          new FalhaTransporteWebhook("Prazo de envio esgotado", {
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
          new FalhaAssinaturaWebhook("preparar_requisicao", { cause: causa }),
      });
      const resposta = yield* transmitir(pedido);
      const corpoResposta = resposta.body;
      const cancelarCorpo: Effect.Effect<void, FalhaLiberacaoRespostaWebhook> =
        corpoResposta === null
          ? Effect.void
          : Effect.tryPromise({
              try: () => corpoResposta.cancel(),
              catch: (causa) =>
                new FalhaLiberacaoRespostaWebhook(resposta.status, {
                  cause: causa,
                }),
            });
      const liberar = cancelarCorpo.pipe(
        Effect.timeout("5 seconds"),
        Effect.mapError((causa) =>
          Cause.isTimeoutError(causa)
            ? new FalhaLiberacaoRespostaWebhook(resposta.status, {
                cause: causa,
              })
            : causa,
        ),
      );
      return { codigoResposta: resposta.status, liberar };
    });
