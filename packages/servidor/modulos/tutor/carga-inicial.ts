import type {
  BlocoId,
  PublicacaoAtualAulaParaIndice,
  PublicacaoAtualDocumentoParaIndice,
} from "@mind/contrato";
import { Effect, Redacted } from "effect";

import {
  FalhaCargaTutor,
  fontesDaAula,
  fontesDaLegenda,
  fontesDoDocumento,
  prepararEmbeddingsTutor,
} from "./indexador";
import type { tutorPublicacoes } from "./schema";

export const prepararAulaInicialTutor = (
  publicacao: PublicacaoAtualAulaParaIndice,
  legendas: ReadonlyMap<BlocoId, string>,
) =>
  Effect.gen(function* () {
    const { aula, cursoId, versaoId } = publicacao;
    const fontes = fontesDaAula(aula);
    const falhasTranscricao: ((typeof tutorPublicacoes.$inferInsert.falhasTranscricao)[number] & {
      falha: FalhaCargaTutor;
    })[] = [];
    let temVideo = false;
    for (const bloco of aula.blocos) {
      if (bloco.tipo !== "video") continue;
      temVideo = true;
      const legenda = legendas.get(bloco.id);
      if (legenda === undefined) {
        falhasTranscricao.push({
          origem: "carga_inicial",
          blocoId: bloco.id,
          etapa: "leitura",
          codigo: "nao_encontrado",
          falha: new FalhaCargaTutor({
            causa: new Error(`Legenda ausente para o bloco ${bloco.id}`),
          }),
        });
        continue;
      }
      const leitura = yield* Effect.try({
        try: () => fontesDaLegenda(aula, bloco.id, legenda),
        catch: (causa) => new FalhaCargaTutor({ causa }),
      }).pipe(
        Effect.match({
          onFailure: (falha) => ({ estado: "falha" as const, falha }),
          onSuccess: (trechos) => ({ estado: "sucesso" as const, trechos }),
        }),
      );
      if (leitura.estado === "falha") {
        falhasTranscricao.push({
          origem: "carga_inicial",
          blocoId: bloco.id,
          etapa: "interpretacao",
          codigo: "falha_interpretacao",
          falha: leitura.falha,
        });
        continue;
      }
      fontes.push(...leitura.trechos);
    }
    const trechos = yield* prepararEmbeddingsTutor(fontes).pipe(
      Effect.mapError(
        (falha) =>
          new FalhaCargaTutor({
            causa: Redacted.make({ falha, falhasTranscricao }),
          }),
      ),
    );
    const fonte = {
      chave: { tipo: "aula" as const, fonteId: aula.id, versaoId, cursoId },
      transcricao:
        falhasTranscricao.length > 0
          ? ("indisponivel" as const)
          : temVideo
            ? ("indexada" as const)
            : ("nao_necessaria" as const),
      falhasTranscricao: falhasTranscricao.map(
        ({ falha, ...diagnostico }) => diagnostico,
      ),
      trechos,
    };
    if (falhasTranscricao.length > 0) {
      return {
        estado: "parcial" as const,
        fonte,
        falhas: Redacted.make(falhasTranscricao),
      };
    }
    return {
      estado: "preparada" as const,
      fonte,
    };
  });

export const prepararDocumentoInicialTutor = (
  publicacao: PublicacaoAtualDocumentoParaIndice,
) =>
  Effect.gen(function* () {
    const { documento, versaoId } = publicacao;
    const trechos = yield* prepararEmbeddingsTutor(
      fontesDoDocumento(documento),
    );
    return {
      chave: {
        tipo: "documento" as const,
        fonteId: documento.id,
        versaoId,
        cursoId: null,
      },
      transcricao: "nao_necessaria" as const,
      falhasTranscricao: [],
      trechos,
    };
  });
