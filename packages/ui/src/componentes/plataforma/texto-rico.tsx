import { useEffect, useState } from "react";
import {
  EditorContent,
  Node,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  type LucideIcon,
} from "lucide-react";

import type { TextoRico } from "@mind/contrato";

import { documentoDoEditor, textoDoEditor } from "@/lib/texto-rico";
import { cn } from "@/lib/utils";

/**
 * O contrato só guarda listas de um nível. O item aceita um parágrafo e Tab
 * não mexe no recuo, então o que se vê no editor é o que se salva, e o
 * teclado continua levando o foco de um controle ao outro.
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

/** Classes do texto dentro do editor, iguais à leitura da aula do aluno. */
const classesDoDocumento =
  "leitura min-h-[1.6em] outline-none [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-titulo-3 [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:text-lg [&_h3]:font-black [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_p:first-child]:mt-0 [&_ul]:list-disc [&_ul]:pl-6";

interface Comando {
  readonly rotulo: string;
  readonly Icone: LucideIcon;
  readonly ativo: (editor: Editor) => boolean;
  readonly aplicar: (editor: Editor) => void;
}

const comandos: readonly Comando[] = [
  {
    rotulo: "Parágrafo",
    Icone: Pilcrow,
    ativo: (editor) => editor.isActive("paragraph"),
    aplicar: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    rotulo: "Título",
    Icone: Heading2,
    ativo: (editor) => editor.isActive("heading", { level: 2 }),
    aplicar: (editor) =>
      editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    rotulo: "Subtítulo",
    Icone: Heading3,
    ativo: (editor) => editor.isActive("heading", { level: 3 }),
    aplicar: (editor) =>
      editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    rotulo: "Negrito",
    Icone: Bold,
    ativo: (editor) => editor.isActive("bold"),
    aplicar: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    rotulo: "Itálico",
    Icone: Italic,
    ativo: (editor) => editor.isActive("italic"),
    aplicar: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    rotulo: "Lista",
    Icone: List,
    ativo: (editor) => editor.isActive("bulletList"),
    aplicar: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    rotulo: "Lista numerada",
    Icone: ListOrdered,
    ativo: (editor) => editor.isActive("orderedList"),
    aplicar: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
];

/**
 * Texto rico editável no próprio lugar, sem caixa em volta, como numa página.
 * A barra de formatação aparece quando o texto está em edição; os atalhos do
 * Tiptap valem (Ctrl+B, Ctrl+I, "## " para título, "- " para lista).
 */
export function TextoRicoEditavel({
  id,
  rotulo,
  valor,
  textoDeApoio,
  aoMudar,
  desabilitado = false,
  className,
}: {
  id: string;
  rotulo: string;
  valor: TextoRico | null;
  textoDeApoio: string;
  aoMudar: (texto: TextoRico | null) => void;
  desabilitado?: boolean;
  className?: string;
}) {
  const [vazio, setVazio] = useState(valor === null);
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
        listItem: false,
        strike: false,
        underline: false,
      }),
      itemDeUmNivel,
    ],
    content: documentoDoEditor(valor),
    editorProps: {
      attributes: {
        id,
        "aria-label": rotulo,
        "aria-multiline": "true",
        role: "textbox",
        class: classesDoDocumento,
      },
    },
    onUpdate: ({ editor: atual }) => {
      const texto = textoDoEditor(atual.getJSON());
      setVazio(texto === null);
      aoMudar(texto);
    },
  });
  const estado = useEditorState({
    editor,
    selector: ({ editor: atual }) =>
      atual === null ? null : comandos.map((comando) => comando.ativo(atual)),
  });
  useEffect(() => {
    if (editor !== null) editor.setEditable(!desabilitado);
  }, [editor, desabilitado]);

  return (
    <div className={cn("group/texto relative", className)}>
      <div
        role="toolbar"
        aria-label={`Formatação de ${rotulo}`}
        className="pointer-events-none absolute -top-14 left-0 z-20 flex max-w-full gap-0.5 overflow-x-auto rounded-pilula bg-dark p-1 opacity-0 shadow-flutuante transition-opacity duration-200 group-focus-within/texto:pointer-events-auto group-focus-within/texto:opacity-100"
      >
        {comandos.map((comando, indice) => (
          <button
            key={comando.rotulo}
            type="button"
            title={comando.rotulo}
            aria-label={comando.rotulo}
            aria-pressed={estado === null ? false : estado[indice]}
            disabled={editor === null || desabilitado}
            onMouseDown={(evento) => evento.preventDefault()}
            onClick={() => {
              if (editor !== null) comando.aplicar(editor);
            }}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-pilula text-light transition-colors hover:bg-cinza-300 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-light aria-pressed:bg-light aria-pressed:text-dark md:size-10"
          >
            <comando.Icone aria-hidden className="size-4" />
          </button>
        ))}
      </div>
      {vazio ? (
        <p
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 text-corpo text-muted-foreground"
        >
          {textoDeApoio}
        </p>
      ) : null}
      {editor === null ? (
        <p className="text-muted-foreground" role="status">
          Abrindo o editor…
        </p>
      ) : (
        <EditorContent editor={editor} />
      )}
    </div>
  );
}
