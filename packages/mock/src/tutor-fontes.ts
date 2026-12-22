import {
  aplicarMascaramento,
  type DocumentoEditor,
  type FonteTutor,
  type NoTexto,
} from "@mind/contrato";

import type { AulaCatalogo } from "./dados/catalogo";

export const mascararFonteTutorMock = (fonte: FonteTutor): FonteTutor => {
  const titulo = aplicarMascaramento(fonte.titulo).saida.texto;
  const trecho = aplicarMascaramento(fonte.trecho).saida.texto;
  if (fonte.tipo === "documento") {
    return {
      tipo: fonte.tipo,
      documentoId: fonte.documentoId,
      titulo,
      trecho,
      secao: aplicarMascaramento(fonte.secao).saida.texto,
    };
  }
  return {
    tipo: fonte.tipo,
    aulaId: fonte.aulaId,
    href: fonte.href,
    titulo,
    trecho,
  };
};

const linhas = (no: NoTexto) =>
  (no.tipo === "lista" ? no.itens : [no.trechos]).map((linha) =>
    linha.map(({ texto }) => texto).join(""),
  );

export const fontesDaAulaTutorMock = (aula: AulaCatalogo) => {
  const { id, titulo, blocos } = aula.publicada;
  return blocos.flatMap((bloco): FonteTutor[] => {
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
        return bloco.conteudo
          .flatMap(linhas)
          .filter((linha) => linha.trim().length > 0)
          .map(fonte);
      case "video":
        return aula.roteiro.filter((fala) => fala.trim().length > 0).map(fonte);
      case "citacao":
        return [fonte(bloco.texto)];
      case "imagem":
        // A descrição acessível não substitui uma legenda citável.
        if (bloco.legenda === null) return [];
        return [fonte(bloco.legenda)];
      case "reflita":
      case "material":
        return [];
    }
  });
};

export const fontesDasAulasTutorMock = (aulas: readonly AulaCatalogo[]) =>
  aulas.flatMap(fontesDaAulaTutorMock);

/** Só recebe documentos publicados pelo dono do acervo. */
export const fontesDosDocumentosTutorMock = (
  documentos: readonly (NonNullable<DocumentoEditor["publicado"]> &
    Pick<DocumentoEditor, "id">)[],
): readonly FonteTutor[] =>
  documentos.flatMap(({ id: documentoId, titulo, conteudo }) => {
    let secao = titulo;
    return conteudo.flatMap((no): FonteTutor[] => {
      if (no.tipo === "titulo") {
        secao = no.trechos.map(({ texto }) => texto).join("");
        return [];
      }
      return linhas(no).flatMap((trecho): FonteTutor[] =>
        trecho.trim() === ""
          ? []
          : [
              {
                tipo: "documento",
                documentoId,
                titulo,
                secao,
                trecho,
              },
            ],
      );
    });
  });
