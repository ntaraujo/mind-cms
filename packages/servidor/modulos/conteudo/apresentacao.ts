import type {
  ArquivoMidiaId,
  AulaPersistida,
  LeituraMidiaAula,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Data, Effect } from "effect";

/** A emissão do endereço de uma mídia falhou; a aula segue com o bloco marcado. */
class FalhaEmissaoMidia extends Data.TaggedError("FalhaEmissaoMidia")<{
  readonly arquivoId: ArquivoMidiaId;
  readonly causa: unknown;
}> {}

export const apresentarAula = (
  aula: AulaPersistida,
  lerMidia: (arquivoId: ArquivoMidiaId) => Promise<string>,
) => {
  // A falha de uma mídia fica com a mídia: o bloco sai marcado como falho e
  // a aula segue (§2.4).
  const emitir = (arquivoId: ArquivoMidiaId) =>
    Effect.tryPromise({
      try: () => lerMidia(arquivoId),
      catch: (causa) => new FalhaEmissaoMidia({ arquivoId, causa }),
    }).pipe(
      Effect.match({
        onSuccess: (url): LeituraMidiaAula => ({ situacao: "disponivel", url }),
        onFailure: ({ causa }): LeituraMidiaAula => ({
          situacao: "falhou",
          codigo: causa instanceof ORPCError ? causa.code : "FALHA_EMISSAO",
        }),
      }),
    );
  return Effect.forEach(
    aula.blocos,
    (bloco) =>
      Effect.gen(function* () {
        switch (bloco.tipo) {
          case "video": {
            const { arquivoId, legendaId, ...dados } = bloco;
            const [url, legendasUrl] = yield* Effect.all(
              [emitir(arquivoId), emitir(legendaId)],
              { concurrency: 2 },
            );
            return { ...dados, url, legendasUrl };
          }
          case "imagem":
          case "material": {
            const { arquivoId, ...dados } = bloco;
            const url = yield* emitir(arquivoId);
            return { ...dados, url };
          }
          default:
            return bloco;
        }
      }),
    { concurrency: "unbounded" },
  ).pipe(Effect.map((blocos) => ({ ...aula, blocos })));
};
