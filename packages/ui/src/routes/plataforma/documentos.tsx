import { useState } from "react";
import { Link, createFileRoute, useBlocker } from "@tanstack/react-router";
import {
  BookA,
  CircleCheck,
  CircleHelp,
  LifeBuoy,
  LoaderCircle,
  ScrollText,
  Upload,
  type LucideIcon,
} from "lucide-react";

import type {
  DadosDocumentoApoio,
  DocumentoEditor,
  TextoRico,
} from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { EstadoVazio } from "@/componentes/estados";
import { AvisoFalha, FalhaDaTela } from "@/componentes/plataforma/estados";
import { SeloSituacao } from "@/componentes/plataforma/selo-situacao";
import { TextoRicoEditavel } from "@/componentes/plataforma/texto-rico";
import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";
import { Label } from "@/componentes/ui/label";
import { executar, motivoDaFalha } from "@/lib/chamada";
import { formatarHora } from "@/lib/formato";
import { situacaoConteudo } from "@/lib/situacao-conteudo";
import { cn } from "@/lib/utils";

type TipoDocumento = DadosDocumentoApoio["tipo"];

const sobreTipo: Readonly<
  Record<
    TipoDocumento,
    {
      readonly rotulo: string;
      readonly uso: string;
      readonly Icone: LucideIcon;
    }
  >
> = {
  faq: {
    rotulo: "Perguntas frequentes",
    uso: "Dúvidas sobre a plataforma que o tutor responde direto.",
    Icone: CircleHelp,
  },
  glossario: {
    rotulo: "Glossário",
    uso: "Os conceitos das aulas em uma frase cada.",
    Icone: BookA,
  },
  politica: {
    rotulo: "Política em linguagem simples",
    uso: "O que acontece com os dados do aluno, sem juridiquês.",
    Icone: ScrollText,
  },
  protocolo_crise: {
    rotulo: "Protocolo de crise",
    uso: "O que o tutor diz quando alguém relata risco. Revise com cuidado.",
    Icone: LifeBuoy,
  },
};

export const Route = createFileRoute("/plataforma/documentos")({
  // O documento pedido fica como veio: um que não está na lista aparece como
  // não encontrado, em vez de abrir outro no lugar.
  validateSearch: (search: Record<string, unknown>): { doc?: string } => {
    const doc = search["doc"];
    return doc === undefined ? {} : { doc: String(doc) };
  },
  // A tela copia os dados para editar; sem cache, quem volta vê o que mudou.
  gcTime: 0,
  loader: ({ context: { cliente } }) =>
    executar((signal) =>
      cliente.conteudoGestao.listarDocumentos(undefined, { signal }),
    ),
  head: () => ({ meta: [{ title: "Documentos de apoio · Plataforma" }] }),
  component: TelaDocumentos,
});

function TelaDocumentos() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return <FalhaDaTela titulo="os documentos de apoio" falha={leitura} />;
  return <Documentos iniciais={leitura.valor} />;
}

function Documentos({ iniciais }: { iniciais: readonly DocumentoEditor[] }) {
  const { doc } = Route.useSearch();
  const [documentos, setDocumentos] = useState(iniciais);
  // Sem escolha no endereço, abre o primeiro da lista.
  const escolhido =
    doc === undefined
      ? documentos[0]
      : documentos.find((item) => item.id === doc);

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPainel
        titulo="Documentos de apoio"
        descricao="O tutor responde também a partir destes textos. Só a versão publicada entra no índice dele."
      />
      {documentos.length === 0 ? (
        <EstadoVazio titulo="Nenhum documento de apoio" nivel="h2">
          Os documentos de FAQ, glossário, política e protocolo de crise
          aparecem aqui quando existirem no conteúdo.
        </EstadoVazio>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <nav aria-label="Documentos" className="lg:sticky lg:top-8">
            <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {documentos.map((item) => {
                const sobre = sobreTipo[item.rascunho.tipo];
                const ativo =
                  escolhido !== undefined && item.id === escolhido.id;
                return (
                  <li key={item.id} className="shrink-0 lg:shrink">
                    <Link
                      to="/plataforma/documentos"
                      search={{ doc: item.id }}
                      aria-current={ativo ? "page" : undefined}
                      className={cn(
                        "flex w-64 items-start gap-3 rounded-cartao p-4 transition-colors hover:bg-card lg:w-full",
                        ativo ? "bg-card" : "bg-transparent",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-redondo",
                          ativo ? "bg-dark text-light" : "bg-card",
                        )}
                      >
                        <sobre.Icone className="size-5" />
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-bold">
                          {item.rascunho.titulo}
                        </span>
                        <SeloSituacao
                          situacao={situacaoConteudo(
                            item.rascunho,
                            item.publicado,
                          )}
                          curto
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          {escolhido === undefined ? (
            <EstadoVazio titulo="Documento não encontrado" nivel="h2">
              O endereço aponta para um documento que não está na lista. Escolha
              um dos documentos ao lado.
            </EstadoVazio>
          ) : (
            <EditorDocumento
              key={escolhido.id}
              documento={escolhido}
              aoMudar={(atualizado) =>
                setDocumentos((atuais) =>
                  atuais.map((item) =>
                    item.id === atualizado.id ? atualizado : item,
                  ),
                )
              }
            />
          )}
        </div>
      )}
    </div>
  );
}

type Envio =
  | { readonly fase: "parado" }
  | { readonly fase: "salvando" }
  | { readonly fase: "publicando" }
  | { readonly fase: "feito"; readonly texto: string; readonly em: string }
  | { readonly fase: "falhou"; readonly motivo: string };

function EditorDocumento({
  documento,
  aoMudar,
}: {
  documento: DocumentoEditor;
  aoMudar: (documento: DocumentoEditor) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [titulo, setTitulo] = useState(documento.rascunho.titulo);
  const [conteudo, setConteudo] = useState<TextoRico | null>(
    documento.rascunho.conteudo,
  );
  const [salvoTitulo, setSalvoTitulo] = useState(documento.rascunho.titulo);
  const [salvoConteudo, setSalvoConteudo] = useState<TextoRico | null>(
    documento.rascunho.conteudo,
  );
  const [envio, setEnvio] = useState<Envio>({ fase: "parado" });
  const sobre = sobreTipo[documento.rascunho.tipo];
  const alterado =
    titulo !== salvoTitulo ||
    JSON.stringify(conteudo) !== JSON.stringify(salvoConteudo);
  const ocupado = envio.fase === "salvando" || envio.fase === "publicando";
  const situacao = situacaoConteudo(documento.rascunho, documento.publicado);

  const bloqueio = useBlocker({
    shouldBlockFn: () => alterado || ocupado,
    enableBeforeUnload: alterado || ocupado,
    withResolver: true,
  });

  async function salvar(): Promise<DocumentoEditor | null> {
    if (titulo.trim() === "") {
      setEnvio({ fase: "falhou", motivo: "Dê um título ao documento." });
      return null;
    }
    if (conteudo === null) {
      setEnvio({ fase: "falhou", motivo: "O documento não pode ficar vazio." });
      return null;
    }
    setEnvio({ fase: "salvando" });
    const resultado = await executar((signal) =>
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
    if (!resultado.ok) {
      setEnvio({
        fase: "falhou",
        motivo: motivoDaFalha("salvar o documento", resultado),
      });
      return null;
    }
    setSalvoTitulo(titulo);
    setSalvoConteudo(conteudo);
    aoMudar(resultado.valor);
    setEnvio({
      fase: "feito",
      texto: "Rascunho salvo",
      em: new Date().toISOString(),
    });
    return resultado.valor;
  }

  async function publicar() {
    if (ocupado) return;
    const base = alterado ? await salvar() : documento;
    if (base === null) return;
    setEnvio({ fase: "publicando" });
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.publicarDocumento(
        { documentoId: base.id },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setEnvio({
        fase: "falhou",
        motivo: motivoDaFalha("publicar o documento", resultado),
      });
      return;
    }
    aoMudar({ ...base, publicado: base.rascunho });
    setEnvio({
      fase: "feito",
      texto: "Publicado",
      em: new Date().toISOString(),
    });
  }

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-cartao bg-card p-5 md:p-10">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex flex-col gap-1">
          <p className="rotulo flex items-center gap-2">
            <sobre.Icone aria-hidden className="size-4" />
            {sobre.rotulo}
          </p>
          <p className="text-sm text-muted-foreground">{sobre.uso}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeloSituacao situacao={situacao} curto />
          <Button
            variant="outline"
            size="sm"
            disabled={ocupado || !alterado}
            onClick={() => void salvar()}
          >
            Salvar
          </Button>
          <Button
            size="sm"
            disabled={ocupado || (!alterado && situacao === "publicado")}
            onClick={() => void publicar()}
          >
            <Upload aria-hidden />
            {alterado ? "Salvar e publicar" : "Publicar"}
          </Button>
        </div>
      </div>
      <p
        role="status"
        className="flex min-h-5 items-center gap-1.5 text-sm text-muted-foreground"
      >
        {envio.fase === "salvando" || envio.fase === "publicando" ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            {envio.fase === "salvando" ? "Salvando" : "Publicando"}
          </>
        ) : alterado ? (
          <>
            <span aria-hidden className="size-2 rounded-redondo bg-coral" />
            Mudanças não salvas
          </>
        ) : envio.fase === "feito" ? (
          <>
            <CircleCheck aria-hidden className="size-4 text-check" />
            {envio.texto} às {formatarHora(envio.em)}
          </>
        ) : null}
      </p>
      {envio.fase === "falhou" ? <AvisoFalha>{envio.motivo}</AvisoFalha> : null}
      <Label htmlFor="documento-titulo" className="sr-only">
        Título do documento
      </Label>
      <textarea
        id="documento-titulo"
        rows={1}
        value={titulo}
        onChange={(evento) => setTitulo(evento.target.value)}
        className="w-full resize-none bg-transparent text-titulo-2 outline-none [field-sizing:content]"
      />
      <TextoRicoEditavel
        id="documento-conteudo"
        rotulo={`Texto de ${sobre.rotulo}`}
        valor={documento.rascunho.conteudo}
        textoDeApoio="Escreva o documento. Use ## para título e - para lista."
        aoMudar={setConteudo}
        className="pt-4"
      />

      {bloqueio.status === "blocked" ? (
        <Dialog
          open
          onOpenChange={(abrir) => {
            if (!abrir) bloqueio.reset();
          }}
        >
          <DialogContent showCloseButton={false} className="md:max-w-md">
            <DialogHeader>
              <DialogTitle>Sair sem salvar?</DialogTitle>
              <DialogDescription>
                As mudanças neste documento ainda não foram salvas. Se sair
                agora, elas se perdem.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={bloqueio.reset}>
                Continuar editando
              </Button>
              <Button variant="destructive" onClick={bloqueio.proceed}>
                Sair sem salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </article>
  );
}
