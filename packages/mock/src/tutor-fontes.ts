import type { FonteTutor, NoTexto } from "@mind/contrato";

import type { ArquivosConteudo, AulaCatalogo } from "./dados/catalogo";

const linhas = (no: NoTexto) =>
  (no.tipo === "lista" ? no.itens : [no.trechos]).map((linha) =>
    linha.map(({ texto }) => texto).join(""),
  );

export const fontesDasAulasTutorMock = (
  aulas: readonly AulaCatalogo[],
): readonly FonteTutor[] =>
  aulas.flatMap((aula) => {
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
          return aula.roteiro
            .filter((fala) => fala.trim().length > 0)
            .map(fonte);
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
  });

export const fontesDosDocumentosTutorMock = (
  arquivos: ArquivosConteudo,
): readonly FonteTutor[] =>
  [...arquivos.entries()]
    .filter(([caminho]) => caminho.startsWith("documentos/"))
    .flatMap(([caminho, corpo]) => {
      const documentoId = caminho
        .slice("documentos/".length)
        .replace(/\.md$/, "");
      const linhas = corpo.replace(/\r\n/g, "\n").split("\n");
      const titulo = linhas
        .find((linha) => linha.startsWith("# "))
        ?.slice(2)
        .trim();
      if (!titulo) throw new Error(`Documento sem título: ${caminho}`);

      const fontes: FonteTutor[] = [];
      let secao = titulo;
      let paragrafo: string[] = [];
      const fechar = () => {
        const trecho = paragrafo.join(" ").replace(/\*\*/g, "").trim();
        paragrafo = [];
        if (trecho)
          fontes.push({
            tipo: "documento",
            documentoId,
            titulo,
            secao,
            trecho,
          });
      };
      for (const linha of linhas) {
        if (linha.startsWith("# ")) continue;
        if (linha.startsWith("## ")) {
          fechar();
          secao = linha.slice(3).trim();
        } else if (linha.trim() === "") {
          fechar();
        } else {
          paragrafo.push(linha.trim());
        }
      }
      fechar();
      return fontes;
    });
