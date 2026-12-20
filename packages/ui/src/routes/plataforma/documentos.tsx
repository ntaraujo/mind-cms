import { useId, useRef, useState } from "react";
import { focarSituacao } from "@/lib/foco";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { LoaderCircle, Pencil } from "lucide-react";

import type { DocumentoEditor, TextoRico } from "@mind/contrato";

import { EditorTextoRico } from "@/componentes/editor-texto";
import { CabecalhoTela } from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { SeloSituacao } from "@/componentes/situacao-conteudo";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { situacaoConteudo } from "@/lib/situacao-conteudo";

export const Route = createFileRoute("/plataforma/documentos")({
  loader: ({ context: { cliente } }) =>
    lerComPrazo((signal) =>
      cliente.conteudoGestao.listarDocumentos(undefined, { signal }),
    ),
  head: () => ({
    meta: [{ title: "Documentos de apoio · Plataforma · Trilhas" }],
  }),
  component: TelaDocumentos,
});

const rotuloTipo: Readonly<
  Record<DocumentoEditor["rascunho"]["tipo"], string>
> = {
  faq: "Perguntas frequentes",
  glossario: "Glossário",
  politica: "Política em linguagem simples",
  protocolo_crise: "Protocolo de crise",
};

const ordemTipo: readonly DocumentoEditor["rascunho"]["tipo"][] = [
  "faq",
  "glossario",
  "politica",
  "protocolo_crise",
];

function EdicaoDocumento({
  documento,
  aoFechar,
}: {
  documento: DocumentoEditor;
  aoFechar: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState(documento.rascunho.titulo);
  const [conteudo, setConteudo] = useState<TextoRico | null>(
    documento.rascunho.conteudo,
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // O texto segue editável durante o salvamento. Se mudar depois do clique,
  // a edição fica aberta e avisa, em vez de fechar e perder a mudança.
  const atual = useRef({ titulo, conteudo });
  atual.current = { titulo, conteudo };

  const salvar = async () => {
    if (salvando) return;
    if (conteudo === null) {
      setErro("O documento não pode ficar sem texto.");
      return;
    }
    setSalvando(true);
    setErro(null);
    setAviso(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.editarDocumento(
        {
          documentoId: documento.id,
          dados: {
            tipo: documento.rascunho.tipo,
            titulo: titulo.trim(),
            conteudo,
          },
        },
        { signal },
      ),
    );
    setSalvando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("salvar", resultado));
      return;
    }
    if (
      atual.current.titulo !== titulo ||
      JSON.stringify(atual.current.conteudo) !== JSON.stringify(conteudo)
    ) {
      setAviso(
        "O rascunho foi salvo como estava quando você clicou em Salvar. Você mudou o texto depois; salve de novo para gravar a mudança.",
      );
      await router.invalidate();
      return;
    }
    aoFechar();
    await router.invalidate();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-titulo`}>Título</Label>
        <Input
          id={`${id}-titulo`}
          value={titulo}
          onChange={(campo) => {
            setErro(null);
            setAviso(null);
            setTitulo(campo.target.value);
          }}
        />
      </div>
      <EditorTextoRico
        id={`${id}-conteudo`}
        rotulo={`Texto de ${rotuloTipo[documento.rascunho.tipo]}`}
        valor={conteudo}
        aoMudar={(valor) => {
          setAviso(null);
          setConteudo(valor);
        }}
      />
      <div role="status">
        {aviso === null ? null : (
          <p className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
            {aviso}
          </p>
        )}
      </div>
      {erro === null ? null : (
        <p role="alert" className="text-sm font-bold text-destructive">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button aria-disabled={salvando} onClick={() => void salvar()}>
          {salvando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : null}
          Salvar rascunho
        </Button>
        <Button
          variant="outline"
          aria-disabled={salvando}
          onClick={() => {
            if (!salvando) aoFechar();
          }}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function CartaoDocumento({ documento }: { documento: DocumentoEditor }) {
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const regiaoSituacao = useRef<HTMLDivElement>(null);
  const situacao = situacaoConteudo(documento.rascunho, documento.publicado);

  const publicar = async (botao: HTMLElement) => {
    if (publicando) return;
    setPublicando(true);
    const resultado = await enviarFormulario((signal) =>
      cliente.conteudoGestao.publicarDocumento(
        { documentoId: documento.id },
        { signal },
      ),
    );
    setPublicando(false);
    if (!resultado.ok) {
      setAviso(motivoDaFalha("publicar", resultado));
      return;
    }
    focarSituacao(botao, regiaoSituacao.current, () =>
      setAviso("Documento publicado."),
    );
    await router.invalidate();
  };

  return (
    <Card asChild>
      <li>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <p className="rotulo">{rotuloTipo[documento.rascunho.tipo]}</p>
            <h2 className="text-titulo-3">{documento.rascunho.titulo}</h2>
          </div>
          <SeloSituacao situacao={situacao} />
        </div>
        {editando ? (
          <EdicaoDocumento
            documento={documento}
            aoFechar={() => setEditando(false)}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditando(true)}>
              <Pencil aria-hidden />
              Editar rascunho
            </Button>
            <Button
              disabled={!publicando && situacao === "publicado"}
              aria-disabled={publicando}
              onClick={(evento) => void publicar(evento.currentTarget)}
            >
              {publicando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              Publicar
            </Button>
          </div>
        )}
        <div ref={regiaoSituacao} role="status" tabIndex={-1}>
          {aviso === null ? null : <p className="text-sm font-bold">{aviso}</p>}
        </div>
        {aviso === null && situacao === "publicado" && !editando ? (
          <p className="text-sm text-muted-foreground">
            A versão publicada é igual ao rascunho. Edite o rascunho para
            publicar de novo.
          </p>
        ) : null}
      </li>
    </Card>
  );
}

function TelaDocumentos() {
  const documentos = Route.useLoaderData();
  const ordenados = [...documentos].sort(
    (a, b) =>
      ordemTipo.indexOf(a.rascunho.tipo) - ordemTipo.indexOf(b.rascunho.tipo),
  );
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela titulo="Documentos de apoio">
        O tutor responde também por estes documentos, sempre pela versão
        publicada.
      </CabecalhoTela>
      {ordenados.length === 0 ? (
        <EstadoVazio titulo="Nenhum documento" nivel="h2">
          Os documentos de apoio aparecem aqui.
        </EstadoVazio>
      ) : (
        <ul className="flex flex-col gap-4">
          {ordenados.map((documento) => (
            <CartaoDocumento key={documento.id} documento={documento} />
          ))}
        </ul>
      )}
    </div>
  );
}
