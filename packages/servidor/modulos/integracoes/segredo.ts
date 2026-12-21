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
  const importar = Effect.tryPromise({
    try: async () => {
      const valor = Redacted.value(chaveAmbiente);
      const formato = chaveWebhookSchema.safeParse(valor);
      if (!formato.success) {
        throw new FormatoChaveProtecaoInvalido(
          "Chave de proteção ausente ou inválida",
        );
      }
      const bytes = decodificar(formato.data);
      try {
        return await crypto.subtle.importKey(
          "raw",
          bytes,
          { name: "AES-GCM" },
          false,
          ["encrypt", "decrypt"],
        );
      } finally {
        bytes.fill(0);
      }
    },
    catch: (cause) =>
      new ProtecaoWebhookIndisponivel({
        etapa:
          cause instanceof FormatoChaveProtecaoInvalido
            ? "validar_chave"
            : "importar_chave",
        cause: Redacted.make(
          cause instanceof Error || cause instanceof DOMException
            ? cause
            : new Error("Falha ao importar a chave de proteção", { cause }),
        ),
      }),
  });

  return {
    selar: (
      vinculo: VinculoSegredoWebhook,
      segredo: Redacted.Redacted<string>,
    ) =>
      Effect.gen(function* () {
        const chave = yield* importar;
        return yield* Effect.tryPromise({
          try: async (): Promise<EnvelopeSegredoWebhook> => {
            const nonce = crypto.getRandomValues(new Uint8Array(12));
            const bytes = decodificar(Redacted.value(segredo));
            try {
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
            } finally {
              bytes.fill(0);
            }
          },
          catch: (cause) =>
            new ProtecaoWebhookIndisponivel({
              etapa: "selar",
              cause: Redacted.make(
                cause instanceof Error || cause instanceof DOMException
                  ? cause
                  : new Error(
                      "Não foi possível proteger o segredo do destino",
                      { cause },
                    ),
              ),
            }),
        });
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
