import {
  type DocumentoApoio,
  type FonteTutor,
  type NoTexto,
  type PublicacaoAtualAulaParaIndice,
  type ClienteContrato,
  type EventoDominio,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Context, Data, Effect, Redacted } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { mascararFonteTutor } from "./mascara-fontes";
import type { criarModelosWorkersAI } from "./modelos";
import { indexarPublicacao, type IndicePublicacaoTutor } from "./repositorio";
import { tutorPublicacoes } from "./schema";
import { textoWebVtt } from "@mind/contrato";

export class FalhaCargaTutor extends Data.TaggedError("FalhaCargaTutor")<{
  readonly causa: unknown;
}> {}

export type EventoPublicacaoTutor = Extract<
  EventoDominio,
  { tipo: "aula.publicada" | "documento_apoio.publicado" }
>;

export type LeitorPublicacaoTutor =
  ClienteContrato["conteudoPublicacaoServico"] &
    ClienteContrato["midiaTutorServico"];

export interface MaterialIndexavelTutor {
  readonly fontes: readonly FonteTutor[];
  readonly falhaTranscricao: FalhaCargaTutor | null;
}

const codigoFalhaLeitura = (
  causa: unknown,
): Extract<
  (typeof tutorPublicacoes.$inferInsert.falhasTranscricao)[number],
  { etapa: "leitura" }
>["codigo"] => {
  if (causa instanceof ORPCError) {
    switch (causa.code) {
      case "NAO_ENCONTRADO":
        return "nao_encontrado";
      case "CONFLITO":
        return "conflito";
      case "SEM_PERMISSAO":
        return "sem_permissao";
    }
  }
  return "falha_servico";
};

const linhasPublicadas = (no: NoTexto) =>
  (no.tipo === "lista" ? no.itens : [no.trechos]).map((linha) =>
    linha.map(({ texto }) => texto).join(""),
  );

export const fontesDaAula = ({
  id,
  titulo,
  blocos,
}: PublicacaoAtualAulaParaIndice["aula"]) =>
  blocos.flatMap((bloco): FonteTutor[] => {
    const fonte = (trecho: string): FonteTutor => ({
      tipo: "aula",
      aulaId: id,
      titulo,
      href: `/aulas/${encodeURIComponent(id)}#${encodeURIComponent(bloco.id)}`,
      trecho,
    });
    switch (bloco.tipo) {
      case "texto":
      case "aplique":
        return bloco.conteudo.flatMap(linhasPublicadas).map(fonte);
      case "citacao":
        return [fonte(bloco.texto)];
      case "imagem":
        return bloco.legenda === null ? [] : [fonte(bloco.legenda)];
      case "video":
      case "material":
      case "reflita":
        return [];
    }
  });

export const fontesDoDocumento = ({ id, titulo, conteudo }: DocumentoApoio) => {
  let secao = titulo;
  return conteudo.flatMap((no): FonteTutor[] => {
    if (no.tipo === "titulo") {
      secao = no.trechos.map(({ texto }) => texto).join("");
      return [];
    }
    return linhasPublicadas(no).map((trecho) => ({
      tipo: "documento",
      documentoId: id,
      titulo,
      secao,
      trecho,
    }));
  });
};

export const fontesDaLegenda = (
  aula: PublicacaoAtualAulaParaIndice["aula"],
  blocoId: PublicacaoAtualAulaParaIndice["aula"]["blocos"][number]["id"],
  webvtt: string,
) =>
  textoWebVtt(webvtt).pipe(
    Effect.map((trechos) =>
      trechos.map((trecho): FonteTutor => ({
        tipo: "aula",
        aulaId: aula.id,
        titulo: aula.titulo,
        href: `/aulas/${encodeURIComponent(aula.id)}#${encodeURIComponent(blocoId)}`,
        trecho,
      })),
    ),
  );

const fracionar = (fonte: FonteTutor): FonteTutor[] => {
  const trechos: FonteTutor[] = [];
  let restante = fonte.trecho.trim();
  while (restante.length > 0) {
    const limite = 1_000;
    const ultimoEspaco = restante.lastIndexOf(" ", limite);
    const corte =
      restante.length <= limite
        ? restante.length
        : ultimoEspaco > 0
          ? ultimoEspaco
          : limite;
    trechos.push({ ...fonte, trecho: restante.slice(0, corte) });
    restante = restante.slice(corte).trimStart();
  }
  return trechos;
};

export class EmbeddingsTutor extends Context.Service<
  EmbeddingsTutor,
  ReturnType<typeof criarModelosWorkersAI>["embeddings"]
>()("@mind/servidor/tutor/embeddings") {}

export const prepararEmbeddingsTutor = (
  fontesOriginais: readonly FonteTutor[],
) =>
  Effect.gen(function* () {
    const fontes = fontesOriginais.map(mascararFonteTutor).flatMap(fracionar);
    if (fontes.length === 0) {
      return [];
    }
    const embeddings = yield* EmbeddingsTutor;
    const lotes: FonteTutor[][] = [];
    for (let inicio = 0; inicio < fontes.length; inicio += 16) {
      lotes.push(fontes.slice(inicio, inicio + 16));
    }
    const indexados = yield* Effect.forEach(lotes, (lote) =>
      Effect.gen(function* () {
        const vetores = yield* embeddings(
          lote.map(({ titulo, trecho }) => `${titulo}\n${trecho}`),
        );
        return yield* Effect.forEach(lote, (fonte, posicao) => {
          const vetor = vetores[posicao];
          if (vetor === undefined) {
            return Effect.fail(
              new FalhaCargaTutor({
                causa: new Error("A posição do trecho não tem vetor"),
              }),
            );
          }
          return Effect.succeed({ fonte, vetor });
        });
      }),
    );
    return indexados.flat();
  });

const indexarFontesPublicadas = (
  transacao: TransacaoComContexto,
  evento: EventoPublicacaoTutor,
  lerVersao: Effect.Effect<
    {
      chave: IndicePublicacaoTutor;
      carregar: (
        pendentes:
          typeof tutorPublicacoes.$inferInsert.falhasTranscricao | null,
      ) => Effect.Effect<
        {
          material: MaterialIndexavelTutor;
          transcricao: typeof tutorPublicacoes.$inferInsert.transcricao;
          falhasTranscricao: typeof tutorPublicacoes.$inferInsert.falhasTranscricao;
        },
        FalhaCargaTutor
      >;
    },
    FalhaCargaTutor
  >,
) =>
  indexarPublicacao(transacao, evento, lerVersao, (material) =>
    prepararEmbeddingsTutor(material.fontes),
  ).pipe(
    Effect.map((resultado) => {
      return {
        resultado,
        falhaTranscricao:
          resultado.estado === "texto_indexado"
            ? resultado.material.falhaTranscricao
            : null,
      };
    }),
    Effect.timeout("100 seconds"),
  );

export const indexarAulaPublicadaTutor = (
  transacao: TransacaoComContexto,
  leitor: LeitorPublicacaoTutor,
  evento: Extract<EventoPublicacaoTutor, { tipo: "aula.publicada" }>,
) =>
  indexarFontesPublicadas(
    transacao,
    evento,
    Effect.tryPromise({
      try: (signal) => leitor.aulaAtual(undefined, { signal }),
      catch: (causa) => new FalhaCargaTutor({ causa }),
    }).pipe(
      Effect.map(({ aula, cursoId, versaoId }) => ({
        chave: {
          tipo: "aula" as const,
          fonteId: evento.payload.aulaId,
          versaoId,
          cursoId,
        },
        carregar: (
          pendentes:
            typeof tutorPublicacoes.$inferInsert.falhasTranscricao | null,
        ) =>
          Effect.gen(function* () {
            const fontes = pendentes === null ? fontesDaAula(aula) : [];
            const blocosPendentes =
              pendentes === null
                ? null
                : new Set(pendentes.map(({ blocoId }) => blocoId));
            const falhasTranscricao: ((typeof tutorPublicacoes.$inferInsert.falhasTranscricao)[number] & {
              falha: FalhaCargaTutor;
            })[] = [];
            let temVideo = false;
            for (const bloco of aula.blocos) {
              if (bloco.tipo !== "video") continue;
              temVideo = true;
              if (blocosPendentes !== null && !blocosPendentes.has(bloco.id))
                continue;
              const leitura = yield* Effect.tryPromise({
                try: (signal) =>
                  leitor.lerLegenda(
                    { blocoId: bloco.id, versaoId },
                    { signal },
                  ),
                catch: (causa) => ({
                  etapa: "leitura" as const,
                  codigo: codigoFalhaLeitura(causa),
                  falha: new FalhaCargaTutor({ causa: Redacted.make(causa) }),
                }),
              }).pipe(
                Effect.flatMap(({ webvtt }) =>
                  fontesDaLegenda(aula, bloco.id, webvtt).pipe(
                    Effect.mapError((causa) => ({
                      etapa: "interpretacao" as const,
                      codigo: "falha_interpretacao" as const,
                      falha: new FalhaCargaTutor({
                        causa: Redacted.make(causa),
                      }),
                    })),
                  ),
                ),
                Effect.match({
                  onFailure: (erro) => ({ tipo: "falha" as const, ...erro }),
                  onSuccess: (trechos) => ({
                    tipo: "sucesso" as const,
                    trechos,
                  }),
                }),
              );
              if (leitura.tipo === "falha") {
                falhasTranscricao.push({
                  origem: "publicacao",
                  eventoId: evento.id,
                  blocoId: bloco.id,
                  falha: leitura.falha,
                  ...(leitura.etapa === "leitura"
                    ? { etapa: leitura.etapa, codigo: leitura.codigo }
                    : { etapa: leitura.etapa, codigo: leitura.codigo }),
                });
                continue;
              }
              fontes.push(...leitura.trechos);
            }
            const falhaTranscricao =
              falhasTranscricao.length === 0
                ? null
                : new FalhaCargaTutor({ causa: falhasTranscricao });
            return {
              material: { fontes, falhaTranscricao },
              falhasTranscricao: falhasTranscricao.map(
                ({ falha, ...diagnostico }) => diagnostico,
              ),
              transcricao:
                falhaTranscricao !== null
                  ? ("indisponivel" as const)
                  : temVideo
                    ? ("indexada" as const)
                    : ("nao_necessaria" as const),
            };
          }),
      })),
    ),
  );

export const indexarDocumentoPublicadoTutor = (
  transacao: TransacaoComContexto,
  leitor: LeitorPublicacaoTutor,
  evento: Extract<EventoPublicacaoTutor, { tipo: "documento_apoio.publicado" }>,
) =>
  indexarFontesPublicadas(
    transacao,
    evento,
    Effect.tryPromise({
      try: (signal) => leitor.documentoAtual(undefined, { signal }),
      catch: (causa) => new FalhaCargaTutor({ causa }),
    }).pipe(
      Effect.map(({ documento, versaoId }) => ({
        chave: {
          tipo: "documento",
          fonteId: evento.payload.documentoId,
          versaoId,
          cursoId: null,
        },
        carregar: () =>
          Effect.succeed({
            material: {
              fontes: fontesDoDocumento(documento),
              falhaTranscricao: null,
            },
            transcricao: "nao_necessaria" as const,
            falhasTranscricao: [],
          }),
      })),
    ),
  );

export const consumirPublicacaoTutor = (
  transacao: TransacaoComContexto,
  leitor: LeitorPublicacaoTutor,
  evento: EventoPublicacaoTutor,
) => {
  if (evento.tipo === "aula.publicada") {
    return indexarAulaPublicadaTutor(transacao, leitor, evento);
  }
  return indexarDocumentoPublicadoTutor(transacao, leitor, evento);
};
