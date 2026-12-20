import type { JSONContent } from "@tiptap/react";

import type { NoTexto, TextoRico, Trecho } from "@mind/contrato";

/**
 * Converte entre o texto rico do contrato e o documento do editor (Tiptap).
 * O contrato aceita parágrafos, títulos de nível 2 e 3, listas e as marcas
 * negrito e itálico; o editor só oferece essas peças, então a conversão não
 * perde nada.
 */

type Marca = { readonly type: "bold" | "italic" };

const negrito: Marca = { type: "bold" };
const italico: Marca = { type: "italic" };

const marcasDe = (trecho: Trecho): Marca[] => [
  ...(trecho.negrito ? [negrito] : []),
  ...(trecho.italico ? [italico] : []),
];

const textoDe = (trechos: readonly Trecho[]): JSONContent[] =>
  trechos.map((trecho) => ({
    type: "text",
    text: trecho.texto,
    marks: marcasDe(trecho),
  }));

const noDoEditor = (no: NoTexto): JSONContent => {
  switch (no.tipo) {
    case "paragrafo":
      return { type: "paragraph", content: textoDe(no.trechos) };
    case "titulo":
      return {
        type: "heading",
        attrs: { level: no.nivel },
        content: textoDe(no.trechos),
      };
    case "lista":
      return {
        type: no.ordenada ? "orderedList" : "bulletList",
        content: no.itens.map((linha) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: textoDe(linha) }],
        })),
      };
  }
};

export const documentoDoEditor = (texto: TextoRico | null): JSONContent => ({
  type: "doc",
  content: texto === null ? [{ type: "paragraph" }] : texto.map(noDoEditor),
});

const trechosDe = (no: JSONContent): Trecho[] =>
  (no.content === undefined ? [] : no.content).flatMap((filho) => {
    if (filho.type !== "text" || filho.text === undefined) return [];
    if (filho.text.length === 0) return [];
    const marcas = filho.marks === undefined ? [] : filho.marks;
    return [
      {
        texto: filho.text,
        negrito: marcas.some((marca) => marca.type === "bold"),
        italico: marcas.some((marca) => marca.type === "italic"),
      },
    ];
  });

/**
 * O contrato só tem listas de um nível, mas o editor deixa recuar um item
 * (Tab) e colar listas dentro de listas. Cada parágrafo de um item, e cada
 * item de uma lista interna, vira uma linha da lista, na ordem em que
 * aparece, para nenhum texto se perder ao salvar.
 */
const linhasDaLista = (lista: JSONContent): Trecho[][] =>
  (lista.content === undefined ? [] : lista.content).flatMap((item) =>
    (item.content === undefined ? [] : item.content).flatMap((filho) =>
      filho.type === "bulletList" || filho.type === "orderedList"
        ? linhasDaLista(filho)
        : [trechosDe(filho)],
    ),
  );

/** Devolve null quando o editor não tem texto: o contrato não aceita vazio. */
export const textoDoEditor = (documento: JSONContent): TextoRico | null => {
  const nos = (documento.content === undefined ? [] : documento.content)
    .map((no): NoTexto | null => {
      if (no.type === "paragraph") {
        const trechos = trechosDe(no);
        return trechos.length === 0 ? null : { tipo: "paragrafo", trechos };
      }
      if (no.type === "heading") {
        const nivel: unknown =
          no.attrs === undefined ? undefined : no.attrs["level"];
        const trechos = trechosDe(no);
        if (trechos.length === 0) return null;
        return nivel === 3
          ? { tipo: "titulo", nivel: 3, trechos }
          : { tipo: "titulo", nivel: 2, trechos };
      }
      if (no.type === "bulletList" || no.type === "orderedList") {
        const itens = linhasDaLista(no).filter((linha) => linha.length > 0);
        return itens.length === 0
          ? null
          : { tipo: "lista", ordenada: no.type === "orderedList", itens };
      }
      return null;
    })
    .filter((no): no is NoTexto => no !== null);
  return nos.length === 0 ? null : nos;
};
