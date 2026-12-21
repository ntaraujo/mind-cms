import type {
  ArquivoMidiaId,
  AulaPersistida,
  LeituraMidiaAula,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";

export const apresentarAula = async (
  aula: AulaPersistida,
  lerMidia: (arquivoId: ArquivoMidiaId) => Promise<string>,
) => {
  const emitir = async (arquivoId: ArquivoMidiaId) => {
    try {
      return {
        situacao: "disponivel",
        url: await lerMidia(arquivoId),
      } satisfies LeituraMidiaAula;
    } catch (causa) {
      return {
        situacao: "falhou",
        codigo: causa instanceof ORPCError ? causa.code : "FALHA_EMISSAO",
      } satisfies LeituraMidiaAula;
    }
  };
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
