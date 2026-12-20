import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBlocker } from "@tanstack/react-router";

import type {
  ClienteContrato,
  DadosDocumentoApoio,
  DocumentoEditor,
} from "@mind/contrato";

import { EditorTexto } from "@/componentes/editor-texto";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { comPrazo } from "@/lib/prazo";

export function DocumentosPlataforma({
  cliente,
}: {
  cliente: ClienteContrato;
}) {
  const [documentos, setDocumentos] = useState<readonly DocumentoEditor[]>([]);
  const [documento, setDocumento] = useState<DocumentoEditor | null>(null);
  const [dados, setDados] = useState<DadosDocumentoApoio | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const operacao = useRef(false);
  const alterado =
    documento !== null &&
    dados !== null &&
    JSON.stringify(dados) !== JSON.stringify(documento.rascunho);
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      (alterado && !window.confirm("Descartar as alterações do documento?")),
    enableBeforeUnload: ocupado || alterado,
  });

  useEffect(() => {
    let ativo = true;
    comPrazo(120_000, "Prazo da lista de documentos excedido", (signal) =>
      cliente.conteudoGestao.listarDocumentos(undefined, { signal }),
    )
      .then(
        (lista) => {
          if (ativo) setDocumentos(lista);
        },
        (falha) => {
          if (!(falha instanceof Error)) throw falha;
          if (ativo) setErro(falha);
        },
      )
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [cliente]);

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (operacao.current || documento === null || dados === null) return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
      const atualizado = await comPrazo(
        120_000,
        "Prazo de salvamento excedido; confira o documento antes de repetir",
        (signal) =>
          cliente.conteudoGestao.editarDocumento(
            { documentoId: documento.id, dados },
            { signal },
          ),
      );
      setDocumentos((atuais) =>
        atuais.map((item) => (item.id === atualizado.id ? atualizado : item)),
      );
      setDocumento(atualizado);
      setDados(atualizado.rascunho);
      setMensagem("Rascunho salvo.");
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      operacao.current = false;
      setOcupado(false);
    }
  }

  async function publicar() {
    if (operacao.current || documento === null || alterado) return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
      await comPrazo(
        120_000,
        "Prazo de publicação excedido; confira o documento antes de repetir",
        (signal) =>
          cliente.conteudoGestao.publicarDocumento(
            { documentoId: documento.id },
            { signal },
          ),
      );
      const lista = await comPrazo(
        120_000,
        "Prazo da lista de documentos excedido",
        (signal) =>
          cliente.conteudoGestao.listarDocumentos(undefined, { signal }),
      );
      setDocumentos(lista);
      const atualizado = lista.find((item) => item.id === documento.id);
      if (atualizado === undefined)
        throw new Error("Documento publicado não encontrado na lista");
      setDocumento(atualizado);
      setDados(atualizado.rascunho);
      setMensagem("Documento publicado.");
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      operacao.current = false;
      setOcupado(false);
    }
  }

  return (
    <section id="documentos" className="flex flex-col gap-4">
      <h2 className="text-titulo-3">Documentos de apoio</h2>
      {carregando ? <p role="status">Carregando documentos.</p> : null}
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {mensagem === "" ? null : <p role="status">{mensagem}</p>}
      {documento === null ? (
        <>
          {!carregando && documentos.length === 0 && erro === null ? (
            <p>Nenhum documento disponível.</p>
          ) : null}
          {documentos.map((item) => (
            <Card key={item.id}>
              <p className="font-bold">{item.rascunho.titulo}</p>
              <p>
                {item.rascunho.tipo} ·{" "}
                {item.publicado === null ? "Rascunho" : "Publicado"}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setDocumento(item);
                  setDados(item.rascunho);
                  setMensagem("");
                  setErro(null);
                }}
              >
                Editar documento
              </Button>
            </Card>
          ))}
        </>
      ) : dados === null ? null : (
        <Card>
          <form
            onSubmit={(evento) => void salvar(evento)}
            className="flex flex-col gap-4"
          >
            <fieldset disabled={ocupado} className="flex flex-col gap-4">
              <p>{dados.tipo}</p>
              <Label htmlFor="documento-titulo">Título</Label>
              <Input
                id="documento-titulo"
                required
                value={dados.titulo}
                onChange={(evento) =>
                  setDados({ ...dados, titulo: evento.target.value })
                }
              />
              <EditorTexto
                key={documento.id}
                rotulo="Conteúdo do documento"
                valor={dados.conteudo}
                desabilitado={ocupado}
                aoMudar={(conteudo) =>
                  setDados((atual) =>
                    atual === null ? atual : { ...atual, conteudo },
                  )
                }
              />
              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={!alterado}>
                  Salvar rascunho
                </Button>
                <Button
                  type="button"
                  disabled={alterado}
                  onClick={() => void publicar()}
                >
                  Publicar documento
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (
                      !alterado ||
                      window.confirm("Descartar as alterações do documento?")
                    ) {
                      setDocumento(null);
                      setDados(null);
                    }
                  }}
                >
                  Fechar
                </Button>
              </div>
              {alterado ? <p>Salve as alterações antes de publicar.</p> : null}
            </fieldset>
          </form>
        </Card>
      )}
    </section>
  );
}
