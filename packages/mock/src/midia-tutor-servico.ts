import {
  marcaAuditoria,
  midiaTutorServicoContrato,
  type ContextoInicialServico,
  type PublicacaoAtualAulaParaIndice,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import type { criarNegacaoIndexacao, Definidores } from "./contexto";
import type { criarMidiaMock } from "./midia";

/** A leitura da publicação atual pelo cliente do Conteúdo falhou. */
export class FalhaLeituraPublicacaoAtualMidia extends Data.TaggedError(
  "FalhaLeituraPublicacaoAtualMidia",
)<{ readonly causa: unknown }> {}

/** O arquivo da legenda não é WebVTT. */
export class LegendaNaoWebVtt extends Data.TaggedError("LegendaNaoWebVtt")<{
  readonly tipo: string;
}> {}

/** A leitura do texto da legenda falhou. */
export class FalhaLeituraTextoLegenda extends Data.TaggedError(
  "FalhaLeituraTextoLegenda",
)<{ readonly causa: unknown }> {}

export const criarRotasMidiaTutorServicoMock = (
  { comServico }: Pick<Definidores, "comServico">,
  /** Chamada ao cliente do contrato do Conteúdo. */
  lerPublicacaoAtual: (
    contexto: ContextoInicialServico,
    signal: AbortSignal | undefined,
  ) => Promise<PublicacaoAtualAulaParaIndice>,
  lerArquivoTutor: ReturnType<typeof criarMidiaMock>["lerArquivoTutor"],
  negar: ReturnType<typeof criarNegacaoIndexacao>,
) => ({
  lerLegenda: comServico(midiaTutorServicoContrato.lerLegenda).handler(
    ({ context, input, errors, signal }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (
            context.servico !== "tutor" ||
            context.fato.tipo !== "aula.publicada"
          )
            return yield* negar(
              context,
              midiaTutorServicoContrato.lerLegenda[marcaAuditoria].recurso,
              errors.SEM_PERMISSAO(),
            );
          const { aula, versaoId } = yield* Effect.tryPromise({
            try: () =>
              lerPublicacaoAtual(
                { capacidadeServico: context.capacidadeServico },
                signal,
              ),
            catch: (causa) => new FalhaLeituraPublicacaoAtualMidia({ causa }),
          });
          if (versaoId !== input.versaoId)
            return yield* Effect.fail(errors.CONFLITO());
          const bloco = aula.blocos.find((item) => item.id === input.blocoId);
          if (bloco === undefined || bloco.tipo !== "video")
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          const arquivo = yield* lerArquivoTutor(bloco.legendaId, signal);
          if (arquivo === null)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          if (arquivo.tipo === "alterada")
            return yield* Effect.fail(errors.CONFLITO());
          const tipo = arquivo.conteudo.type;
          if (tipo.split(";")[0]?.trim().toLowerCase() !== "text/vtt")
            return yield* Effect.fail(new LegendaNaoWebVtt({ tipo }));
          const webvtt = yield* Effect.tryPromise({
            try: () => arquivo.conteudo.text(),
            catch: (causa) => new FalhaLeituraTextoLegenda({ causa }),
          });
          return { webvtt };
        }),
      ),
  ),
});
