import type {
  ArquivoMidiaId,
  AulaPersistida,
  FalhaEmissaoMidia,
  LeituraMidiaAula,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Console, Effect } from "effect";

export const apresentarAula = (
  aula: AulaPersistida,
  lerMidia: (
    arquivoId: ArquivoMidiaId,
  ) => Effect.Effect<string, FalhaEmissaoMidia>,
) => {
  // A falha de uma mídia fica com a mídia: o bloco sai marcado como falho e
  // a aula segue (§2.4).
  const emitir = (arquivoId: ArquivoMidiaId) =>
    lerMidia(arquivoId).pipe(
      Effect.map((url): LeituraMidiaAula => ({ situacao: "disponivel", url })),
      Effect.catch(({ arquivoId, causa }) => {
        const codigo = causa instanceof ORPCError ? causa.code : "FALHA_EMISSAO";
        const origem = causa instanceof ORPCError ? causa.cause : causa;
        return Console.error("Falha na emissão de mídia da aula", {
          arquivoId,
          codigo,
          origem:
            origem instanceof Error &&
            "_tag" in origem &&
            typeof origem._tag === "string"
              ? origem._tag
              : null,
        }).pipe(
          Effect.as({ situacao: "falhou", codigo } satisfies LeituraMidiaAula),
        );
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
