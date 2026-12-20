import { useEffect } from "react";
import { EditorContent, Node, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
} from "lucide-react";

import type { TextoRico } from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { documentoDoEditor, textoDoEditor } from "@/lib/texto-rico";
import { cn } from "@/lib/utils";

/**
 * O contrato só guarda listas de um nível. O item aceita só um parágrafo e
 * Tab e Shift-Tab não mexem no recuo, então o que se vê no editor é o que se
 * salva, e o teclado segue levando o foco de um controle a outro.
 */
const itemDeUmNivel = Node.create({
  name: "listItem",
  content: "paragraph",
  defining: true,
  parseHTML: () => [{ tag: "li" }],
  renderHTML: ({ HTMLAttributes }) => ["li", HTMLAttributes, 0],
  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
    };
  },
});

/**
 * O editor de texto rico das aulas e dos documentos de apoio: parágrafo,
 * título, subtítulo, listas, negrito e itálico, que é o que o contrato grava.
 */
export function EditorTextoRico({
  id,
  rotulo,
  valor,
  aoMudar,
}: {
  id: string;
  rotulo: string;
  valor: TextoRico | null;
  aoMudar: (texto: TextoRico | null) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        blockquote: false,
        code: false,
        codeBlock: false,
        hardBreak: false,
        horizontalRule: false,
        link: false,
        strike: false,
        underline: false,
        listItem: false,
      }),
      itemDeUmNivel,
    ],
    content: documentoDoEditor(valor),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": rotulo,
        class:
          "leitura min-h-32 rounded-quadro border border-input bg-card px-5 py-4 text-base focus-visible:border-ring [&_h2]:text-titulo-3 [&_h3]:text-lg [&_h3]:font-black [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6",
      },
    },
    onUpdate: ({ editor: atual }) => aoMudar(textoDoEditor(atual.getJSON())),
  });

  const estado = useEditorState({
    editor,
    selector: ({ editor: atual }) =>
      atual === null
        ? null
        : {
            negrito: atual.isActive("bold"),
            italico: atual.isActive("italic"),
            titulo: atual.isActive("heading", { level: 2 }),
            subtitulo: atual.isActive("heading", { level: 3 }),
            lista: atual.isActive("bulletList"),
            numerada: atual.isActive("orderedList"),
          },
  });

  useEffect(() => () => editor?.destroy(), [editor]);

  const botoes = [
    {
      rotulo: "Parágrafo",
      Icone: Pilcrow,
      ativo: false,
      agir: () => editor?.chain().focus().setParagraph().run(),
    },
    {
      rotulo: "Título",
      Icone: Heading2,
      ativo: estado?.titulo === true,
      agir: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      rotulo: "Subtítulo",
      Icone: Heading3,
      ativo: estado?.subtitulo === true,
      agir: () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      rotulo: "Negrito",
      Icone: Bold,
      ativo: estado?.negrito === true,
      agir: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      rotulo: "Itálico",
      Icone: Italic,
      ativo: estado?.italico === true,
      agir: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      rotulo: "Lista",
      Icone: List,
      ativo: estado?.lista === true,
      agir: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      rotulo: "Lista numerada",
      Icone: ListOrdered,
      ativo: estado?.numerada === true,
      agir: () => editor?.chain().focus().toggleOrderedList().run(),
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div
        role="toolbar"
        aria-label={`Formatação de ${rotulo}`}
        className="flex flex-wrap gap-1"
      >
        {botoes.map(({ rotulo: nome, Icone, ativo, agir }) => (
          <Button
            key={nome}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={nome}
            aria-pressed={ativo}
            disabled={editor === null}
            onClick={agir}
            className={cn(ativo && "bg-muted")}
          >
            <Icone aria-hidden />
          </Button>
        ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
