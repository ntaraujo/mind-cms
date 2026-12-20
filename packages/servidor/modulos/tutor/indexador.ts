import {
  usuarioIdSchema,
  type AulaPublicada,
  type AulaId,
  type DocumentoApoio,
  type DocumentoApoioId,
  type FonteTutor,
  type NoTexto,
  type PublicacaoAtualAulaParaIndice,
  type PublicacaoAtualDocumentoParaIndice,
  type EventoDominio,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import { ModelosTutor } from "./modelos";
import { indexarPublicacao, type IndicePublicacaoTutor } from "./repositorio";

export class FalhaCargaTutor extends Data.TaggedError("FalhaCargaTutor")<{
  readonly causa: unknown;
}> {}

export type EventoPublicacaoTutor = Extract<
  EventoDominio,
  { tipo: "aula.publicada" | "documento_apoio.publicado" }
>;

export interface LeitorPublicacaoTutor {
  readonly aulaAtual: (entrada: {
    aulaId: AulaId;
  }) => Promise<PublicacaoAtualAulaParaIndice>;
  readonly documentoAtual: (entrada: {
    documentoId: DocumentoApoioId;
  }) => Promise<PublicacaoAtualDocumentoParaIndice>;
}

interface MaterialIndexavelTutor {
  readonly fontes: readonly FonteTutor[];
  readonly temVideo: boolean;
}

const usuarioSistema = usuarioIdSchema.parse("sistema");

const linhasPublicadas = (no: NoTexto) =>
  (no.tipo === "lista" ? no.itens : [no.trechos]).map((linha) =>
    linha.map(({ texto }) => texto).join(""),
  );

const fontesDaAula = ({ id, titulo, blocos }: AulaPublicada) =>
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

const fontesDoDocumento = ({ id, titulo, conteudo }: DocumentoApoio) => {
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

const indexarFontesPublicadas = (
  evento: EventoPublicacaoTutor,
  fonte: Pick<IndicePublicacaoTutor, "tipo" | "fonteId">,
  lerVersao: Effect.Effect<
    { chave: IndicePublicacaoTutor; material: MaterialIndexavelTutor },
    FalhaCargaTutor
  >,
) =>
  indexarPublicacao(
    { empresaId: evento.empresa, usuarioId: usuarioSistema },
    evento,
    fonte,
    lerVersao,
    (material) =>
      Effect.gen(function* () {
        const fontes = material.fontes.flatMap(fracionar);
        if (material.temVideo) {
          return yield* Effect.fail(
            new FalhaCargaTutor({
              causa: new Error(
                "A transcrição de vídeo não está disponível para indexação",
              ),
            }),
          );
        }
        if (fontes.length === 0) {
          return [];
        }
        const modelos = yield* ModelosTutor;
        const lotes: FonteTutor[][] = [];
        for (let inicio = 0; inicio < fontes.length; inicio += 16) {
          lotes.push(fontes.slice(inicio, inicio + 16));
        }
        const indexados = yield* Effect.forEach(lotes, (lote) =>
          Effect.gen(function* () {
            const vetores = yield* modelos.embeddings(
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
      }),
  ).pipe(Effect.timeout("100 seconds"));

export const consumirPublicacaoTutor = (
  leitor: LeitorPublicacaoTutor,
  evento: EventoPublicacaoTutor,
) => {
  if (evento.tipo === "aula.publicada") {
    const { aulaId } = evento.payload;
    return indexarFontesPublicadas(
      evento,
      { tipo: "aula", fonteId: aulaId },
      Effect.tryPromise({
        try: () => leitor.aulaAtual({ aulaId }),
        catch: (causa) => new FalhaCargaTutor({ causa }),
      }).pipe(
        Effect.map(({ aula, cursoId, versaoId }) => ({
          chave: { tipo: "aula", fonteId: aulaId, versaoId, cursoId },
          material: {
            fontes: fontesDaAula(aula),
            temVideo: aula.blocos.some(({ tipo }) => tipo === "video"),
          },
        })),
      ),
    );
  }
  const { documentoId } = evento.payload;
  return indexarFontesPublicadas(
    evento,
    { tipo: "documento", fonteId: documentoId },
    Effect.tryPromise({
      try: () => leitor.documentoAtual({ documentoId }),
      catch: (causa) => new FalhaCargaTutor({ causa }),
    }).pipe(
      Effect.map(({ documento, versaoId }) => ({
        chave: {
          tipo: "documento",
          fonteId: documentoId,
          versaoId,
          cursoId: null,
        },
        material: { fontes: fontesDoDocumento(documento), temVideo: false },
      })),
    ),
  );
};
