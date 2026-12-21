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

export const apresentarAula = async (
  aula: AulaPersistida,
  lerMidia: (arquivoId: ArquivoMidiaId) => Promise<string>,
) => {
  const emitir = (arquivoId: ArquivoMidiaId) =>
    Effect.runPromise(
      Effect.tryPromise({
        try: () => lerMidia(arquivoId),
        catch: (causa) => new FalhaEmissaoMidia({ arquivoId, causa }),
      }).pipe(
        Effect.match({
          onSuccess: (url) =>
            ({ situacao: "disponivel", url }) satisfies LeituraMidiaAula,
          onFailure: ({ causa }) =>
            ({
              situacao: "falhou",
              codigo: causa instanceof ORPCError ? causa.code : "FALHA_EMISSAO",
            }) satisfies LeituraMidiaAula,
        }),
      ),
    );
  const blocos = await Promise.all(
    aula.blocos.map(async (bloco) => {
      switch (bloco.tipo) {
        case "video": {
          const { arquivoId, legendaId, ...dados } = bloco;
          const [url, legendasUrl] = await Promise.all([
            emitir(arquivoId),
            emitir(legendaId),
          ]);
          return { ...dados, url, legendasUrl };
        }
        case "imagem":
        case "material": {
          const { arquivoId, ...dados } = bloco;
          const url = await emitir(arquivoId);
          return { ...dados, url };
        }
        default:
          return bloco;
      }
    }),
  );
  return { ...aula, blocos };
};
