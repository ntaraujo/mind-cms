import { z } from "zod";

import { duracoesVideosDemonstracaoSchema } from "./duracoes-videos-demonstracao";
import { midiasDemonstracaoSchema, type ArquivoMidiaId } from "./midia";

export const projetarMidiasPublicasDemonstracao = (
  midias: z.output<typeof midiasDemonstracaoSchema>,
  duracoes: z.output<typeof duracoesVideosDemonstracaoSchema>,
  videosDoInventario: readonly {
    arquivoId: ArquivoMidiaId;
    legendaId: ArquivoMidiaId;
  }[],
) => {
  const videos = new Set(videosDoInventario.map((video) => video.arquivoId));
  const legendas = new Set(videosDoInventario.map((video) => video.legendaId));
  if (
    duracoes.size !== videos.size ||
    [...videos].some((id) => !duracoes.has(id))
  )
    return { estado: "falha", motivo: "duracoes_incompativeis" } as const;
  const { arquivoId, legendaId, duracaoSegundos } = midias.gravacao;
  if (
    arquivoId === legendaId ||
    videos.has(arquivoId) ||
    videos.has(legendaId) ||
    legendas.has(arquivoId) ||
    legendas.has(legendaId) ||
    [...videos].some((id) => legendas.has(id))
  )
    return { estado: "falha", motivo: "referencias_incompativeis" } as const;
  const idsAulas = new Set([...videos, ...legendas]);
  for (const id of idsAulas) {
    if (!midias.arquivos.has(id))
      return { estado: "falha", motivo: "referencia_ausente" } as const;
  }
  const idsPublicos = new Set([...idsAulas, arquivoId, legendaId]);
  return {
    estado: "sucesso",
    valor: {
      duracoes: Object.fromEntries(duracoes),
      gravacao: { arquivoId, legendaId, duracaoSegundos },
      arquivos: Object.fromEntries(
        [...midias.arquivos].filter(([id]) => idsPublicos.has(id)),
      ),
    },
  } as const;
};
