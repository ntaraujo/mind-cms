import {
  usuarioIdSchema,
  type AulaPublicada,
  type AulaPublicadaParaIndice,
  type DocumentoApoio,
  type FonteTutor,
  type NoTexto,
  type TarefaIndexacaoTutor,
  type VersaoAulaPublicadaRef,
  type VersaoDocumentoPublicadoRef,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import { ModelosTutor } from "./modelos";
import { indexarPublicacao, type IndicePublicacaoTutor } from "./repositorio";

export class FalhaCargaTutor extends Data.TaggedError("FalhaCargaTutor")<{
  readonly causa: unknown;
}> {}

type EventoPublicacao = TarefaIndexacaoTutor["evento"];

interface LeitorPublicacaoTutor {
  readonly aula: (
    referencia: VersaoAulaPublicadaRef,
  ) => Effect.Effect<AulaPublicadaParaIndice, Error>;
  readonly documento: (
    referencia: VersaoDocumentoPublicadoRef,
  ) => Effect.Effect<DocumentoApoio, Error>;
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
  evento: EventoPublicacao,
  chave: IndicePublicacaoTutor,
  lerVersao: Effect.Effect<MaterialIndexavelTutor, Error>,
) =>
  indexarPublicacao(
    { empresaId: evento.empresa, usuarioId: usuarioSistema },
    evento,
    chave,
    Effect.gen(function* () {
      const material = yield* lerVersao.pipe(
        Effect.mapError((causa) => new FalhaCargaTutor({ causa })),
      );
      const fontes = material.fontes.flatMap(fracionar);
      if (fontes.length === 0) {
        if (material.temVideo) {
          return yield* Effect.fail(
            new FalhaCargaTutor({
              causa: new Error(
                "A transcrição de vídeo não está disponível para indexação",
              ),
            }),
          );
        }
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
  evento: EventoPublicacao,
) => {
  if (evento.tipo === "aula.publicada") {
    const { aulaId, cursoId, versaoId } = evento.payload;
    return indexarFontesPublicadas(
      evento,
      { tipo: "aula", fonteId: aulaId, versaoId, cursoId },
      leitor.aula({ aulaId, versaoId }).pipe(
        Effect.map(({ aula }) => ({
          fontes: fontesDaAula(aula),
          temVideo: aula.blocos.some(({ tipo }) => tipo === "video"),
        })),
      ),
    );
  }
  const { documentoId, versaoId } = evento.payload;
  return indexarFontesPublicadas(
    evento,
    { tipo: "documento", fonteId: documentoId, versaoId, cursoId: null },
    leitor.documento({ documentoId, versaoId }).pipe(
      Effect.map((documento) => ({
        fontes: fontesDoDocumento(documento),
        temVideo: false,
      })),
    ),
  );
};
