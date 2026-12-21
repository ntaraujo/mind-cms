import type {
  ArquivoMidiaId,
  AulaPersistida,
  LeituraMidiaAula,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

export const apresentarAula = async (
  aula: AulaPersistida,
  lerMidia: (arquivoId: ArquivoMidiaId) => Promise<string>,
) => {
  const emitir = (arquivoId: ArquivoMidiaId) =>
    Effect.runPromise(
      Effect.tryPromise({
        try: () => lerMidia(arquivoId),
        catch: (causa): string =>
          causa instanceof ORPCError ? causa.code : "FALHA_EMISSAO",
      }).pipe(
        Effect.match({
          onSuccess: (url) =>
            ({ situacao: "disponivel", url }) satisfies LeituraMidiaAula,
          onFailure: (codigo) =>
            ({ situacao: "falhou", codigo }) satisfies LeituraMidiaAula,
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
          return { ...dados, url: await emitir(arquivoId) };
        }
        default:
          return bloco;
      }
    }),
  );
  return { ...aula, blocos };
};
