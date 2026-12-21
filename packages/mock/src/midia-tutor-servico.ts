import {
  midiaTutorServicoContrato,
  type ArquivoMidiaId,
  type ContextoInicialServico,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";

import type { Definidores } from "./contexto";

export const criarRotasMidiaTutorServicoMock = (
  { comServico }: Definidores,
  lerPublicacaoAtual: (
    contexto: ContextoInicialServico,
    signal: AbortSignal | undefined,
  ) => Promise<PublicacaoAtualAulaParaIndice>,
  lerArquivoTutor: (
    id: ArquivoMidiaId,
    signal: AbortSignal | undefined,
  ) => Promise<
    { tipo: "encontrada"; conteudo: Blob } | { tipo: "alterada" } | null
  >,
) => ({
  lerLegenda: comServico(midiaTutorServicoContrato.lerLegenda).handler(
    async ({ context, input, errors, signal }) => {
      if (context.servico !== "tutor" || context.fato.tipo !== "aula.publicada")
        throw errors.SEM_PERMISSAO();
      const { aula, versaoId } = await lerPublicacaoAtual(
        { capacidadeServico: context.capacidadeServico },
        signal,
      );
      if (versaoId !== input.versaoId) throw errors.CONFLITO();
      const bloco = aula.blocos.find((item) => item.id === input.blocoId);
      if (bloco === undefined || bloco.tipo !== "video")
        throw errors.NAO_ENCONTRADO();
      const arquivo = await lerArquivoTutor(bloco.legendaId, signal);
      if (arquivo === null) throw errors.NAO_ENCONTRADO();
      if (arquivo.tipo === "alterada") throw errors.CONFLITO();
      if (
        arquivo.conteudo.type.split(";")[0]?.trim().toLowerCase() !== "text/vtt"
      )
        throw new Error("Legenda não é WebVTT");
      return { webvtt: await arquivo.conteudo.text() };
    },
  ),
});
