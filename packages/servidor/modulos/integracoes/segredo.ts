import {
  chaveWebhookSchema,
  type DestinoWebhook,
  type EmpresaId,
} from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";

export type EnvelopeSegredoWebhook = {
  readonly versao: 1;
  readonly nonce: string;
  readonly cifrado: string;
};

export type VinculoSegredoWebhook = {
  readonly empresaId: EmpresaId;
  readonly destinoId: DestinoWebhook["id"];
  readonly url: string;
};

export class ProtecaoWebhookIndisponivel extends Data.TaggedError(
  "ProtecaoWebhookIndisponivel",
)<{
  readonly cause: Redacted.Redacted<Error | DOMException>;
  readonly etapa: "validar_chave" | "importar_chave" | "selar";
}> {}

export class SegredoWebhookInvalido extends Data.TaggedError(
  "SegredoWebhookInvalido",
)<{
  readonly cause: Redacted.Redacted<Error | DOMException>;
  readonly etapa: "validar_envelope" | "autenticar_envelope";
}> {}

class FormatoChaveProtecaoInvalido extends Error {}

const decodificar = (dado: string) =>
  Uint8Array.fromBase64(dado, { alphabet: "base64url" });
const codificar = (dado: Uint8Array) =>
  dado.toBase64({ alphabet: "base64url", omitPadding: true });
const dadosAdicionais = (
  { empresaId, destinoId, url }: VinculoSegredoWebhook,
  versao: number,
) =>
  new TextEncoder().encode(
    JSON.stringify([
      "mind/integracoes/webhook",
      versao,
      empresaId,
      destinoId,
      url,
    ]),
  );

export const criarProtecaoWebhook = (
  chaveAmbiente: Redacted.Redacted<string | undefined>,
) => {
  const falhaImportacao = (cause: unknown) =>
    new ProtecaoWebhookIndisponivel({
      etapa: "importar_chave",
      cause: Redacted.make(
        cause instanceof Error || cause instanceof DOMException
          ? cause
          : new Error("Falha ao importar a chave de proteção", { cause }),
      ),
    });
  const importar = Effect.gen(function* () {
    const formato = yield* Effect.try({
      try: () => chaveWebhookSchema.safeParse(Redacted.value(chaveAmbiente)),
      catch: falhaImportacao,
    });
    if (!formato.success) {
      return yield* new ProtecaoWebhookIndisponivel({
        etapa: "validar_chave",
        cause: Redacted.make(
          new FormatoChaveProtecaoInvalido(
            "Chave de proteção ausente ou inválida",
          ),
        ),
      });
    }
    return yield* Effect.acquireUseRelease(
      Effect.try({
        try: () => decodificar(formato.data),
        catch: falhaImportacao,
      }),
      (bytes) =>
        Effect.tryPromise({
          try: () =>
            crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, [
              "encrypt",
              "decrypt",
            ]),
          catch: falhaImportacao,
        }),
      (bytes) =>
        Effect.sync(() => {
          bytes.fill(0);
        }),
    );
  });

  return {
    selar: (
      vinculo: VinculoSegredoWebhook,
      segredo: Redacted.Redacted<string>,
    ) =>
      Effect.gen(function* () {
        const chave = yield* importar;
        const falhaSelagem = (cause: unknown) =>
          new ProtecaoWebhookIndisponivel({
            etapa: "selar",
            cause: Redacted.make(
              cause instanceof Error || cause instanceof DOMException
                ? cause
                : new Error("Não foi possível proteger o segredo do destino", {
                    cause,
                  }),
            ),
          });
        return yield* Effect.acquireUseRelease(
          Effect.try({
            try: () => ({
              nonce: crypto.getRandomValues(new Uint8Array(12)),
              bytes: decodificar(Redacted.value(segredo)),
            }),
            catch: falhaSelagem,
          }),
          ({ nonce, bytes }) =>
            Effect.tryPromise({
              try: async (): Promise<EnvelopeSegredoWebhook> => {
                const cifrado = await crypto.subtle.encrypt(
                  {
                    name: "AES-GCM",
                    iv: nonce,
                    tagLength: 128,
                    additionalData: dadosAdicionais(vinculo, 1),
                  },
                  chave,
                  bytes,
                );
                return {
                  versao: 1,
                  nonce: codificar(nonce),
                  cifrado: codificar(new Uint8Array(cifrado)),
                };
              },
              catch: falhaSelagem,
            }),
          ({ bytes }) =>
            Effect.sync(() => {
              bytes.fill(0);
            }),
        );
      }),
    abrir: (vinculo: VinculoSegredoWebhook, envelope: EnvelopeSegredoWebhook) =>
      Effect.gen(function* () {
        const chave = yield* importar;
        const { nonce, cifrado } = yield* Effect.try({
          try: () => {
            if (envelope.versao !== 1)
              throw new Error("Versão de proteção não reconhecida");
            const nonce = decodificar(envelope.nonce);
            const cifrado = decodificar(envelope.cifrado);
            if (nonce.byteLength !== 12 || cifrado.byteLength !== 48)
              throw new Error("Envelope fora do formato");
            return { nonce, cifrado };
          },
          catch: (cause) =>
            new SegredoWebhookInvalido({
              etapa: "validar_envelope",
              cause: Redacted.make(
                cause instanceof Error || cause instanceof DOMException
                  ? cause
                  : new Error("Não foi possível validar o envelope", { cause }),
              ),
            }),
        });
        return yield* Effect.tryPromise({
          try: async () => {
            const claro = await crypto.subtle.decrypt(
              {
                name: "AES-GCM",
                iv: nonce,
                tagLength: 128,
                additionalData: dadosAdicionais(vinculo, envelope.versao),
              },
              chave,
              cifrado,
            );
            return Redacted.make(new Uint8Array(claro));
          },
          catch: (cause) =>
            new SegredoWebhookInvalido({
              etapa: "autenticar_envelope",
              cause: Redacted.make(
                cause instanceof Error || cause instanceof DOMException
                  ? cause
                  : new Error(
                      "Não foi possível autenticar o envelope do destino",
                      { cause },
                    ),
              ),
            }),
        });
      }),
  };
};

export type ProtecaoWebhook = ReturnType<typeof criarProtecaoWebhook>;
