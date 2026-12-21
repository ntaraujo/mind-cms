import type { ArquivoMidiaId, BlocoId } from "@mind/contrato";
import { Effect } from "effect";
import {
  tutorPublicacoes,
  tutorTrechos,
} from "../../servidor/modulos/tutor/schema";
import type { TransacaoComContexto } from "../../servidor/src/banco/servico";

import {
  prepararAulaInicialTutor,
  prepararDocumentoInicialTutor,
} from "../../servidor/modulos/tutor/carga-inicial";
import type { mapearAcervoParaPublicacao } from "./acervo-publicacao";

export const prepararFontesTutor = (
  fontes: Effect.Success<
    ReturnType<typeof mapearAcervoParaPublicacao>
  >["fontesTutor"],
  legendasPorArquivo: ReadonlyMap<ArquivoMidiaId, string>,
) =>
  Effect.gen(function* () {
    const aulas = yield* Effect.forEach(fontes.aulas, (publicacao) => {
      const legendasPorBloco = new Map<BlocoId, string>();
      for (const bloco of publicacao.aula.blocos) {
        if (bloco.tipo !== "video") continue;
        const legenda = legendasPorArquivo.get(bloco.legendaId);
        if (legenda !== undefined) legendasPorBloco.set(bloco.id, legenda);
      }
      return prepararAulaInicialTutor(publicacao, legendasPorBloco).pipe(
        Effect.match({
          onFailure: (falha) => ({
            estado: "falha" as const,
            publicacao,
            falha,
          }),
          onSuccess: (resultado) => resultado,
        }),
      );
    });
    const documentos = yield* Effect.forEach(fontes.documentos, (publicacao) =>
      prepararDocumentoInicialTutor(publicacao).pipe(
        Effect.match({
          onFailure: (falha) => ({
            estado: "falha" as const,
            publicacao,
            falha,
          }),
          onSuccess: (fonte) => ({ estado: "preparada" as const, fonte }),
        }),
      ),
    );
    return { resultadosAulas: aulas, resultadosDocumentos: documentos };
  });

export const gravarFontesTutor = (
  tx: TransacaoComContexto,
  fontes: {
    aulas: readonly Effect.Success<
      ReturnType<typeof prepararAulaInicialTutor>
    >["fonte"][];
    documentos: readonly Effect.Success<
      ReturnType<typeof prepararDocumentoInicialTutor>
    >[];
  },
) =>
  Effect.gen(function* () {
    for (const { chave, transcricao, falhasTranscricao, trechos } of [
      ...fontes.aulas,
      ...fontes.documentos,
    ]) {
      const { tipo, fonteId, versaoId, cursoId } = chave;
      yield* tx.consultas.insert(tutorPublicacoes).values({
        tipo,
        fonteId,
        versaoId,
        transcricao,
        falhasTranscricao,
      });
      if (trechos.length > 0)
        yield* tx.consultas.insert(tutorTrechos).values(
          trechos.map(({ fonte, vetor }, ordem) => ({
            tipo,
            fonteId,
            versaoId,
            cursoId,
            ordem,
            fonte,
            vetor,
          })),
        );
    }
  });
