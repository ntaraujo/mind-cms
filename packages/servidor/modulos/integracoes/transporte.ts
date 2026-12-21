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
      const material = Redacted.value(segredo);
      const chave = yield* Effect.tryPromise({
        try: async () => {
          try {
            return await crypto.subtle.importKey(
              "raw",
              material,
              { name: "HMAC", hash: "SHA-256" },
              false,
              ["sign"],
            );
          } finally {
            material.fill(0);
          }
        },
        catch: (causa) =>
          new FalhaAssinaturaWebhook("importar_chave", { cause: causa }),
      });
      const bytes = new TextEncoder().encode(corpo);
      const mac = yield* Effect.tryPromise({
        try: () => crypto.subtle.sign("HMAC", chave, bytes),
        catch: (causa) =>
          new FalhaAssinaturaWebhook("assinar", { cause: causa }),
      });
      const assinatura = Array.from(new Uint8Array(mac), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const pedido = yield* Effect.try({
        try: () =>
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
        catch: (causa) =>
          new FalhaAssinaturaWebhook("preparar_requisicao", { cause: causa }),
      });
      const resposta = yield* Effect.tryPromise({
        try: () => transmitir(pedido),
        catch: (causa) =>
          new FalhaTransporteWebhook("Falha no transporte de webhook", {
            cause: causa,
          }),
      });
      const liberar = Effect.tryPromise({
        try: async () => {
          await resposta.body?.cancel();
        },
        catch: (causa) =>
          new FalhaLiberacaoRespostaWebhook(resposta.status, { cause: causa }),
      }).pipe(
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
