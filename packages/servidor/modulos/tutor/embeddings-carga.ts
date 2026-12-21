import { respostaEmbeddingRestSchema } from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";
import { FalhaModeloTutor, type criarModelosWorkersAI } from "./modelos";

export class FalhaHttpEmbeddingsCarga extends Data.TaggedError(
  "FalhaHttpEmbeddingsCarga",
)<{
  readonly status: number;
}> {}

export const criarEmbeddingsCarga = (
  conta: string,
  token: Redacted.Redacted<string>,
) =>
  ((textos: readonly string[]) =>
    Effect.gen(function* () {
      const resultado = yield* Effect.gen(function* () {
        const resposta = yield* Effect.tryPromise({
          try: (signal) =>
            fetch(
              `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(conta)}/ai/run/@cf/baai/bge-m3`,
              {
                method: "POST",
                redirect: "error",
                headers: {
                  Authorization: `Bearer ${Redacted.value(token)}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  text: [...textos],
                  truncate_inputs: false,
                }),
                signal,
              },
            ),
          catch: (causa) =>
            new FalhaModeloTutor({ operacao: "embedding", causa }),
        });
        if (!resposta.ok) {
          return yield* new FalhaModeloTutor({
            operacao: "embedding",
            causa: new FalhaHttpEmbeddingsCarga({ status: resposta.status }),
          });
        }
        const corpo = yield* Effect.tryPromise({
          try: () => resposta.json(),
          catch: (causa) =>
            new FalhaModeloTutor({ operacao: "embedding", causa }),
        });
        return respostaEmbeddingRestSchema.safeParse(corpo);
      }).pipe(
        Effect.timeoutOrElse({
          duration: "25 seconds",
          orElse: () =>
            Effect.fail(
              new FalhaModeloTutor({
                operacao: "embedding",
                causa: new Error("Prazo do modelo esgotado"),
              }),
            ),
        }),
      );
      if (!resultado.success) {
        return yield* Effect.fail(
          new FalhaModeloTutor({
            operacao: "embedding",
            causa: resultado.error,
          }),
        );
      }
      if (resultado.data.result.data.length !== textos.length) {
        return yield* Effect.fail(
          new FalhaModeloTutor({
            operacao: "embedding",
            causa: new Error("Quantidade de vetores diferente da entrada"),
          }),
        );
      }
      return resultado.data.result.data;
    })) satisfies ReturnType<typeof criarModelosWorkersAI>["embeddings"];
