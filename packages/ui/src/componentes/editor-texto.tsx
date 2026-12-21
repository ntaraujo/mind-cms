import { useEffect, useState } from "react";
import {
  EditorContent,
  Node,
  useEditor,
  useEditorState,
  type JSONContent,
} from "@tiptap/react";
import type { Node as NoProsemirror } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";

import type { NoTexto, TextoRico, Trecho } from "@mind/contrato";

import { Button } from "@/componentes/ui/button";

const itemLista = Node.create({
  name: "listItem",
  content: "paragraph",
  defining: true,
  parseHTML: () => [{ tag: "li" }],
  renderHTML: () => ["li", 0],
});

function documentoDe(texto: TextoRico): JSONContent {
  function linha(trechos: readonly Trecho[]) {
    return trechos.map((trecho) => ({
      type: "text",
      text: trecho.texto,
      marks: [
        ...(trecho.negrito ? [{ type: "bold" }] : []),
        ...(trecho.italico ? [{ type: "italic" }] : []),
      ],
    }));
  }
  return {
    type: "doc",
    content: texto.map((no) => {
      switch (no.tipo) {
        case "paragrafo":
          return { type: "paragraph", content: linha(no.trechos) };
        case "titulo":
          return {
            type: "heading",
            attrs: { level: no.nivel },
            content: linha(no.trechos),
          };
        case "lista":
          return {
            type: no.ordenada ? "orderedList" : "bulletList",
            content: no.itens.map((item) => ({
              type: "listItem",
              content: [{ type: "paragraph", content: linha(item) }],
            })),
          };
      }
    }),
  };
}

/**
 * O documento do editor como texto do contrato. Um nó que o contrato não
 * tem volta como falha, com o motivo, para a tela mostrar em vez de gravar.
 */
function textoDe(
  documento: NoProsemirror,
):
  | { readonly ok: true; readonly texto: NoTexto[] }
  | { readonly ok: false; readonly motivo: string } {
  const resultado: NoTexto[] = [];
  const falhas: string[] = [];
  function linha(no: NoProsemirror) {
    const trechos: Trecho[] = [];
    no.forEach((filho) => {
      trechos.push({
        texto: filho.textContent,
        negrito: filho.marks.some((marca) => marca.type.name === "bold"),
        italico: filho.marks.some((marca) => marca.type.name === "italic"),
      });
    });
    return trechos;
  }
  documento.forEach((no) => {
    if (no.type.name === "paragraph") {
      resultado.push({ tipo: "paragrafo", trechos: linha(no) });
      return;
    }
    if (no.type.name === "heading") {
      const nivel = no.attrs["level"];
      if (nivel !== 2 && nivel !== 3) {
        falhas.push(`Nível de título não suportado: ${String(nivel)}`);
        return;
      }
      resultado.push({ tipo: "titulo", nivel, trechos: linha(no) });
      return;
    }
    if (no.type.name === "bulletList" || no.type.name === "orderedList") {
      const itens: Trecho[][] = [];
      no.forEach((item) =>
        item.forEach((paragrafo) => itens.push(linha(paragrafo))),
      );
      resultado.push({
        tipo: "lista",
        ordenada: no.type.name === "orderedList",
        itens,
      });
      return;
    }
    falhas.push(`Tipo de texto não suportado: ${no.type.name}`);
  });
  return falhas.length === 0
    ? { ok: true, texto: resultado }
    : { ok: false, motivo: falhas.join("; ") };
}

export function EditorTexto({
  valor,
  aoMudar,
  desabilitado,
  rotulo,
}: {
  valor: TextoRico;
  aoMudar: (texto: TextoRico) => void;
  desabilitado: boolean;
  rotulo: string;
}) {
  const [erroColagem, setErroColagem] = useState("");
  const [erroConversao, setErroConversao] = useState("");
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        blockquote: false,
        code: false,
        codeBlock: false,
        hardBreak: false,
        heading: { levels: [2, 3] },
        horizontalRule: false,
        link: false,
        listItem: false,
        strike: false,
        underline: false,
      }),
      itemLista,
    ],
    content: documentoDe(valor),
    editorProps: {
      attributes: {
        "aria-label": rotulo,
        class:
          "min-h-32 rounded-quadro bg-background p-4 outline-2 outline-transparent focus:outline-dark",
      },
      handlePaste: (_view, evento) => {
        if (evento.clipboardData === null) return false;
        const html = evento.clipboardData.getData("text/html");
        if (html === "") return false;
        const documento = new DOMParser().parseFromString(html, "text/html");
        if (documento.querySelector("li li, li p + p") === null) {
          setErroColagem("");
          return false;
        }
        setErroColagem(
          "Cole listas com um único nível e um parágrafo por item.",
        );
        return true;
      },
    },
    onUpdate: ({ editor: atual }) => {
      const texto = textoDe(atual.state.doc);
      if (!texto.ok) {
        setErroConversao(texto.motivo);
        return;
      }
      setErroConversao("");
      aoMudar(texto.texto);
    },
  });
  const formatacao = useEditorState({
    editor,
    selector: ({ editor: atual }) => {
      if (atual === null) return null;
      return {
        paragrafo: atual.isActive("paragraph"),
        titulo2: atual.isActive("heading", { level: 2 }),
        titulo3: atual.isActive("heading", { level: 3 }),
        negrito: atual.isActive("bold"),
        italico: atual.isActive("italic"),
        lista: atual.isActive("bulletList"),
        listaNumerada: atual.isActive("orderedList"),
      };
    },
  });
  useEffect(() => {
    if (editor !== null) editor.setEditable(!desabilitado);
  }, [editor, desabilitado]);
  if (editor === null || formatacao === null)
    return <p role="status">Carregando editor.</p>;
  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label={`Formatação: ${rotulo}`}
      >
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.paragrafo}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.setParagraph().run();
          }}
        >
          Parágrafo
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.titulo2}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.toggleHeading({ level: 2 }).run();
          }}
        >
          Título 2
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.titulo3}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.toggleHeading({ level: 3 }).run();
          }}
        >
          Título 3
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.negrito}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.toggleBold().run();
          }}
        >
          Negrito
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.italico}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.toggleItalic().run();
          }}
        >
          Itálico
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.lista}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.toggleBulletList().run();
          }}
        >
          Lista
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={desabilitado}
          aria-pressed={formatacao.listaNumerada}
          onClick={(evento) => {
            const comando = editor.chain();
            if (evento.detail > 0) comando.focus();
            comando.toggleOrderedList().run();
          }}
        >
          Lista numerada
        </Button>
      </div>
      {erroColagem === "" ? null : <p role="alert">{erroColagem}</p>}
      {erroConversao === "" ? null : (
        <p role="alert">
          A alteração não foi aplicada ao texto: {erroConversao}
        </p>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
