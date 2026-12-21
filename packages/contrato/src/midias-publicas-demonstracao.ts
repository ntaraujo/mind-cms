import { z } from "zod";

import { duracoesVideosDemonstracaoSchema } from "./duracoes-videos-demonstracao";
import {
  arquivosMidiasDemonstracaoSchema,
  gravacaoDemonstracaoSchema,
  midiasDemonstracaoSchema,
  type ArquivoMidiaId,
} from "./midia";

const verificarReferencias = (
  duracoes: z.output<typeof duracoesVideosDemonstracaoSchema>,
  gravacao: z.output<typeof gravacaoDemonstracaoSchema>,
  arquivos: z.output<typeof arquivosMidiasDemonstracaoSchema>,
) => {
  if (gravacao.arquivoId === gravacao.legendaId)
    return "A gravação e sua legenda devem ter identificadores distintos";
  for (const id of duracoes.keys()) {
    if (!arquivos.has(id)) return "Vídeo de aula ausente do mapa de arquivos";
    if (id === gravacao.arquivoId || id === gravacao.legendaId)
      return "A gravação deve ser separada dos vídeos de aula";
  }
  return null;
};

export const midiasPublicasDemonstracaoSchema = z
  .strictObject({
    duracoes: duracoesVideosDemonstracaoSchema,
    gravacao: gravacaoDemonstracaoSchema,
    arquivos: arquivosMidiasDemonstracaoSchema,
  })
  .refine((midias) => midias.arquivos.has(midias.gravacao.arquivoId), {
    path: ["gravacao", "arquivoId"],
    error: "Gravação ausente do mapa de arquivos",
  })
  .refine((midias) => midias.arquivos.has(midias.gravacao.legendaId), {
    path: ["gravacao", "legendaId"],
    error: "Legenda da gravação ausente do mapa de arquivos",
  })
  .refine(
    (midias) =>
      verificarReferencias(
        midias.duracoes,
        midias.gravacao,
        midias.arquivos,
      ) === null,
    {
      path: ["duracoes"],
      error: "Referências de mídia da demonstração inconsistentes",
    },
  );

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
