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
import {
  abrirIndicePublicacao,
  fecharIndicePublicacao,
  gravarIndicePublicacao,
} from "./repositorio";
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

const linkBloco = (aulaId: string, blocoId: string) =>
  `/aulas/${encodeURIComponent(aulaId)}#${encodeURIComponent(blocoId)}`;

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
      href: linkBloco(id, bloco.id),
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
        href: linkBloco(aula.id, blocoId),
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

const lerAula = (
  leitor: LeitorPublicacaoTutor,
  evento: Extract<EventoPublicacaoTutor, { tipo: "aula.publicada" }>,
) =>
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
                leitor.lerLegenda({ blocoId: bloco.id, versaoId }, { signal }),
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
          return { fontes, falhasTranscricao, temVideo };
        }),
    })),
  );

const lerDocumento = (
  leitor: LeitorPublicacaoTutor,
  evento: Extract<EventoPublicacaoTutor, { tipo: "documento_apoio.publicado" }>,
) =>
  Effect.tryPromise({
    try: (signal) => leitor.documentoAtual(undefined, { signal }),
    catch: (causa) => new FalhaCargaTutor({ causa }),
  }).pipe(
    Effect.map(({ documento, versaoId }) => ({
      chave: {
        tipo: "documento" as const,
        fonteId: evento.payload.documentoId,
        versaoId,
        cursoId: null,
      },
      carregar: () =>
        Effect.succeed({
          fontes: fontesDoDocumento(documento),
          temVideo: false,
          falhasTranscricao: [],
        }),
    })),
  );

const lerVersao = (
  leitor: LeitorPublicacaoTutor,
  evento: EventoPublicacaoTutor,
) =>
  evento.tipo === "aula.publicada"
    ? lerAula(leitor, evento)
    : lerDocumento(leitor, evento);

export const lerPublicacaoTutor = (
  transacao: TransacaoComContexto,
  leitor: LeitorPublicacaoTutor,
  evento: EventoPublicacaoTutor,
) =>
  Effect.gen(function* () {
    const existente = yield* abrirIndicePublicacao(
      transacao,
      evento,
      "leitura",
    );
    yield* fecharIndicePublicacao(transacao);
    const { chave, carregar } = yield* lerVersao(leitor, evento);
    const parcial = existente?.versaoId === chave.versaoId;
    if (parcial && existente.transcricao !== "indisponivel") return null;
    const material = yield* carregar(
      parcial ? existente.falhasTranscricao : null,
    );
    return { chave, parcial, material };
  });

export const prepararPublicacaoTutor = (
  leitura: NonNullable<Effect.Success<ReturnType<typeof lerPublicacaoTutor>>>,
) =>
  Effect.gen(function* () {
    const { chave, parcial, material } = leitura;
    const trechos = yield* prepararEmbeddingsTutor(material.fontes);
    return {
      chave,
      parcial,
      trechos,
      temVideo: material.temVideo,
      falhas: material.falhasTranscricao,
    };
  });

export const confirmarPublicacaoTutor = (
  transacao: TransacaoComContexto,
  leitor: LeitorPublicacaoTutor,
  evento: EventoPublicacaoTutor,
  preparada: Effect.Success<ReturnType<typeof prepararPublicacaoTutor>>,
) =>
  Effect.gen(function* () {
    const existente = yield* abrirIndicePublicacao(
      transacao,
      evento,
      "confirmacao",
    );
    const { chave } = yield* lerVersao(leitor, evento);
    if (
      chave.versaoId !== preparada.chave.versaoId ||
      chave.cursoId !== preparada.chave.cursoId
    )
      return null;
    const mesmaVersao = existente?.versaoId === chave.versaoId;
    if (mesmaVersao && existente.transcricao !== "indisponivel") return null;
    if (!mesmaVersao && preparada.parcial)
      return yield* new FalhaCargaTutor({
        causa: new Error("Índice parcial substituído durante a preparação"),
      });
    const pendentes = mesmaVersao
      ? new Set(
          existente.falhasTranscricao.map(({ blocoId }) =>
            linkBloco(chave.fonteId, blocoId),
          ),
        )
      : null;
    const trechos =
      pendentes === null
        ? preparada.trechos
        : preparada.trechos.filter(
            ({ fonte }) => fonte.tipo === "aula" && pendentes.has(fonte.href),
          );
    const falhas = preparada.falhas.filter(
      ({ blocoId }) =>
        pendentes === null || pendentes.has(linkBloco(chave.fonteId, blocoId)),
    );
    yield* gravarIndicePublicacao(
      transacao,
      chave,
      mesmaVersao,
      falhas.length > 0
        ? "indisponivel"
        : preparada.temVideo
          ? "indexada"
          : "nao_necessaria",
      falhas.map(({ falha, ...diagnostico }) => diagnostico),
      trechos,
    );
    return falhas.length === 0 ? null : new FalhaCargaTutor({ causa: falhas });
  }).pipe(Effect.tap(() => fecharIndicePublicacao(transacao)));
