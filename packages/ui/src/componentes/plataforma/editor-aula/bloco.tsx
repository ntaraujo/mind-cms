import { useState } from "react";
import { Download, Lightbulb, Lock } from "lucide-react";

import type { ClienteContrato, Pilar } from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { TextoRicoEditavel } from "@/componentes/plataforma/texto-rico";
import type { BlocoEmEdicao } from "@/componentes/plataforma/editor-aula/blocos";
import {
  ArquivoAnexado,
  AreaDeEnvio,
  useEnderecoDoArquivo,
  type EstadoEnvio,
} from "@/componentes/plataforma/editor-aula/midia";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { motivoDaFalha } from "@/lib/chamada";
import {
  enviarMidiaDoCatalogo,
  lerDuracaoDoVideo,
  type EnviarUpload,
} from "@/lib/envio-midia";
import { cn } from "@/lib/utils";

type De<T extends BlocoEmEdicao["tipo"]> = Extract<BlocoEmEdicao, { tipo: T }>;

/** Campo de texto sem caixa, que cresce com o conteúdo, como numa página. */
const textoLivre =
  "w-full resize-none bg-transparent outline-none [field-sizing:content] placeholder:text-muted-foreground focus-visible:outline-none max-md:min-h-11";

export interface PropsBloco<T extends BlocoEmEdicao["tipo"]> {
  readonly bloco: De<T>;
  readonly pilar: Pilar;
  readonly cliente: ClienteContrato;
  readonly enviarUpload: EnviarUpload;
  readonly aoMudar: (bloco: De<T>) => void;
}

/**
 * Cada bloco aparece como o aluno vai ler, e se edita no próprio lugar:
 * "Aplique isso" na cor da jornada, "Reflita" no cartão escuro, citação com a
 * barra coral. O que muda é só que os textos aceitam digitação.
 */
export function ConteudoDoBloco({
  bloco,
  pilar,
  cliente,
  enviarUpload,
  aoMudar,
}: {
  bloco: BlocoEmEdicao;
  pilar: Pilar;
  cliente: ClienteContrato;
  enviarUpload: EnviarUpload;
  aoMudar: (bloco: BlocoEmEdicao) => void;
}) {
  const comum = { pilar, cliente, enviarUpload, aoMudar };
  switch (bloco.tipo) {
    case "texto":
      return <BlocoTexto bloco={bloco} {...comum} />;
    case "aplique":
      return <BlocoAplique bloco={bloco} {...comum} />;
    case "reflita":
      return <BlocoReflita bloco={bloco} {...comum} />;
    case "citacao":
      return <BlocoCitacao bloco={bloco} {...comum} />;
    case "video":
      return <BlocoVideo bloco={bloco} {...comum} />;
    case "imagem":
      return <BlocoImagem bloco={bloco} {...comum} />;
    case "material":
      return <BlocoMaterial bloco={bloco} {...comum} />;
  }
}

function BlocoTexto({ bloco, aoMudar }: PropsBloco<"texto">) {
  return (
    <TextoRicoEditavel
      id={`bloco-${bloco.id}`}
      rotulo="Texto da aula"
      className="max-md:[&_[role=textbox]]:min-h-11 max-md:[&>[role=toolbar]]:max-w-[calc(100%-3.25rem)]"
      valor={bloco.conteudo}
      textoDeApoio="Escreva aqui. Use ## para título e - para lista."
      aoMudar={(conteudo) => aoMudar({ ...bloco, conteudo })}
    />
  );
}

function BlocoAplique({ bloco, pilar, aoMudar }: PropsBloco<"aplique">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-cartao p-6 md:p-8",
        corDoPilar[pilar].tom16,
      )}
    >
      <p className="rotulo flex items-center gap-2">
        <Lightbulb aria-hidden className="size-4" />
        Aplique isso
      </p>
      <TextoRicoEditavel
        id={`bloco-${bloco.id}`}
        rotulo="Atividade para aplicar"
        className="max-md:[&_[role=textbox]]:min-h-11"
        valor={bloco.conteudo}
        textoDeApoio="Descreva uma ação concreta para esta semana."
        aoMudar={(conteudo) => aoMudar({ ...bloco, conteudo })}
      />
    </div>
  );
}

function BlocoReflita({ bloco, aoMudar }: PropsBloco<"reflita">) {
  const id = `bloco-${bloco.id}`;
  return (
    <div className="superficie-escura flex flex-col gap-4 rounded-cartao bg-dark p-6 text-light md:p-10">
      <label
        htmlFor={id}
        className="text-sm font-bold tracking-[0.04em] text-coral uppercase"
      >
        Reflita
      </label>
      <textarea
        id={id}
        rows={1}
        value={bloco.pergunta}
        placeholder="Qual pergunta o aluno leva para pensar?"
        onChange={(evento) =>
          aoMudar({ ...bloco, pergunta: evento.target.value })
        }
        className={cn(
          textoLivre,
          "max-w-[34ch] text-titulo-3 text-light placeholder:text-cinza-200 md:text-titulo-2",
        )}
      />
      <p className="inline-flex items-center gap-2 text-sm text-cinza-100">
        <Lock aria-hidden className="size-4" />A resposta do aluno é privada; a
        empresa só vê agregados.
      </p>
    </div>
  );
}

function BlocoCitacao({ bloco, aoMudar }: PropsBloco<"citacao">) {
  return (
    <figure className="flex flex-col gap-2 border-l-4 border-coral pl-5">
      <Label htmlFor={`bloco-${bloco.id}`} className="sr-only">
        Texto da citação
      </Label>
      <textarea
        id={`bloco-${bloco.id}`}
        rows={1}
        value={bloco.texto}
        placeholder="A frase em destaque"
        onChange={(evento) => aoMudar({ ...bloco, texto: evento.target.value })}
        className={cn(textoLivre, "text-titulo-3")}
      />
      <figcaption className="flex items-center gap-1 text-sm text-muted-foreground">
        <span aria-hidden>—</span>
        <Label htmlFor={`bloco-${bloco.id}-autoria`} className="sr-only">
          Autoria
        </Label>
        <input
          id={`bloco-${bloco.id}-autoria`}
          value={bloco.autoria}
          placeholder="Quem disse"
          onChange={(evento) =>
            aoMudar({ ...bloco, autoria: evento.target.value })
          }
          className={cn(textoLivre, "text-sm font-bold")}
        />
      </figcaption>
    </figure>
  );
}

function BlocoVideo({
  bloco,
  cliente,
  enviarUpload,
  aoMudar,
}: PropsBloco<"video">) {
  const [envioVideo, setEnvioVideo] = useState<EstadoEnvio>({
    fase: "parado",
  });
  const [envioLegenda, setEnvioLegenda] = useState<EstadoEnvio>({
    fase: "parado",
  });
  const [trocandoVideo, setTrocandoVideo] = useState(false);
  const [trocandoLegenda, setTrocandoLegenda] = useState(false);
  const endereco = useEnderecoDoArquivo(cliente, bloco.arquivoId);

  async function enviarVideo(arquivo: File) {
    setEnvioVideo({ fase: "enviando", nome: arquivo.name });
    const duracao = await lerDuracaoDoVideo(arquivo);
    if (!duracao.ok) {
      setEnvioVideo({
        fase: "falhou",
        motivo: motivoDaFalha("ler o vídeo", duracao),
      });
      return;
    }
    const enviado = await enviarMidiaDoCatalogo({
      cliente,
      enviarUpload,
      arquivo,
      tipo: "video",
      duracaoSegundos: duracao.valor,
    });
    if (!enviado.ok) {
      setEnvioVideo({
        fase: "falhou",
        motivo: motivoDaFalha("enviar o vídeo", enviado),
      });
      return;
    }
    setEnvioVideo({ fase: "parado" });
    setTrocandoVideo(false);
    aoMudar({
      ...bloco,
      arquivoId: enviado.valor,
      duracaoSegundos: duracao.valor,
    });
  }

  async function enviarLegenda(arquivo: File) {
    setEnvioLegenda({ fase: "enviando", nome: arquivo.name });
    const enviado = await enviarMidiaDoCatalogo({
      cliente,
      enviarUpload,
      arquivo,
      tipo: "transcricao",
      duracaoSegundos: null,
    });
    if (!enviado.ok) {
      setEnvioLegenda({
        fase: "falhou",
        motivo: motivoDaFalha("enviar a legenda", enviado),
      });
      return;
    }
    setEnvioLegenda({ fase: "parado" });
    setTrocandoLegenda(false);
    aoMudar({ ...bloco, legendaId: enviado.valor });
  }

  const minutos =
    bloco.duracaoSegundos === null
      ? null
      : `${Math.floor(bloco.duracaoSegundos / 60)} min ${String(bloco.duracaoSegundos % 60).padStart(2, "0")} s`;

  return (
    <div className="flex flex-col gap-3">
      {bloco.arquivoId === null || trocandoVideo ? (
        <AreaDeEnvio
          rotulo="Escolha o vídeo ou solte aqui"
          detalhe="MP4. A duração é lida do próprio arquivo."
          aceita="video/mp4"
          estado={envioVideo}
          aoEscolher={(arquivo) => void enviarVideo(arquivo)}
        />
      ) : (
        <>
          {endereco === null ? (
            <div className="grid aspect-video w-full place-items-center rounded-cartao bg-muted text-sm text-muted-foreground">
              Carregando a prévia
            </div>
          ) : endereco.ok ? (
            <video
              src={endereco.valor}
              controls
              preload="metadata"
              className="aspect-video w-full rounded-cartao bg-dark"
            />
          ) : (
            <p className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
              {motivoDaFalha("mostrar a prévia do vídeo", endereco)}
            </p>
          )}
          <ArquivoAnexado
            rotulo={minutos === null ? "Vídeo anexado" : `Vídeo de ${minutos}`}
            aoTrocar={() => setTrocandoVideo(true)}
          />
        </>
      )}
      {bloco.legendaId === null || trocandoLegenda ? (
        <AreaDeEnvio
          compacta
          rotulo="Escolha a legenda (WebVTT)"
          detalhe="Obrigatória: todo vídeo tem legenda."
          aceita=".vtt,text/vtt"
          estado={envioLegenda}
          aoEscolher={(arquivo) => void enviarLegenda(arquivo)}
        />
      ) : (
        <ArquivoAnexado
          rotulo="Legenda anexada"
          aoTrocar={() => setTrocandoLegenda(true)}
        />
      )}
    </div>
  );
}

function BlocoImagem({
  bloco,
  cliente,
  enviarUpload,
  aoMudar,
}: PropsBloco<"imagem">) {
  const [envio, setEnvio] = useState<EstadoEnvio>({ fase: "parado" });
  const [trocando, setTrocando] = useState(false);
  const endereco = useEnderecoDoArquivo(cliente, bloco.arquivoId);

  async function enviar(arquivo: File) {
    setEnvio({ fase: "enviando", nome: arquivo.name });
    const enviado = await enviarMidiaDoCatalogo({
      cliente,
      enviarUpload,
      arquivo,
      tipo: "imagem",
      duracaoSegundos: null,
    });
    if (!enviado.ok) {
      setEnvio({
        fase: "falhou",
        motivo: motivoDaFalha("enviar a imagem", enviado),
      });
      return;
    }
    setEnvio({ fase: "parado" });
    setTrocando(false);
    aoMudar({ ...bloco, arquivoId: enviado.valor });
  }

  return (
    <figure className="flex flex-col gap-3">
      {bloco.arquivoId === null || trocando ? (
        <AreaDeEnvio
          rotulo="Escolha a imagem ou solte aqui"
          detalhe="JPG, PNG ou WebP."
          aceita="image/*"
          estado={envio}
          aoEscolher={(arquivo) => void enviar(arquivo)}
        />
      ) : endereco === null ? (
        <div className="grid aspect-[16/9] w-full place-items-center rounded-cartao bg-muted text-sm text-muted-foreground">
          Carregando a prévia
        </div>
      ) : endereco.ok ? (
        <div className="group/imagem relative">
          <img
            src={endereco.valor}
            alt={bloco.descricao}
            className="w-full rounded-cartao bg-muted"
          />
          <button
            type="button"
            onClick={() => setTrocando(true)}
            className="absolute top-3 right-3 cursor-pointer rounded-pilula bg-light px-4 py-2 text-sm font-bold shadow-flutuante max-md:min-h-11"
          >
            Trocar imagem
          </button>
        </div>
      ) : (
        <p className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
          {motivoDaFalha("mostrar a prévia da imagem", endereco)}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`bloco-${bloco.id}`}>Descrição da imagem</Label>
          <Input
            id={`bloco-${bloco.id}`}
            value={bloco.descricao}
            placeholder="O que a imagem mostra"
            onChange={(evento) =>
              aoMudar({ ...bloco, descricao: evento.target.value })
            }
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`bloco-${bloco.id}-legenda`}>
            Legenda (opcional)
          </Label>
          <Input
            id={`bloco-${bloco.id}-legenda`}
            value={bloco.legenda}
            onChange={(evento) =>
              aoMudar({ ...bloco, legenda: evento.target.value })
            }
          />
        </div>
      </div>
    </figure>
  );
}

function BlocoMaterial({
  bloco,
  cliente,
  enviarUpload,
  aoMudar,
}: PropsBloco<"material">) {
  const [envio, setEnvio] = useState<EstadoEnvio>({ fase: "parado" });
  const [trocando, setTrocando] = useState(false);

  async function enviar(arquivo: File) {
    setEnvio({ fase: "enviando", nome: arquivo.name });
    const enviado = await enviarMidiaDoCatalogo({
      cliente,
      enviarUpload,
      arquivo,
      tipo: "anexo",
      duracaoSegundos: null,
    });
    if (!enviado.ok) {
      setEnvio({
        fase: "falhou",
        motivo: motivoDaFalha("enviar o material", enviado),
      });
      return;
    }
    setEnvio({ fase: "parado" });
    setTrocando(false);
    aoMudar({
      ...bloco,
      arquivoId: enviado.valor,
      titulo:
        bloco.titulo === ""
          ? arquivo.name.replace(/\.[^.]+$/, "")
          : bloco.titulo,
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-cartao border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-redondo bg-background"
        >
          <Download className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Label htmlFor={`bloco-${bloco.id}`} className="sr-only">
            Título do material
          </Label>
          <input
            id={`bloco-${bloco.id}`}
            value={bloco.titulo}
            placeholder="Nome do material, como o aluno vai ver"
            onChange={(evento) =>
              aoMudar({ ...bloco, titulo: evento.target.value })
            }
            className={cn(textoLivre, "font-bold")}
          />
          {bloco.arquivoId === null || trocando ? null : (
            <ArquivoAnexado
              rotulo="Arquivo anexado"
              aoTrocar={() => setTrocando(true)}
            />
          )}
        </div>
      </div>
      {bloco.arquivoId === null || trocando ? (
        <AreaDeEnvio
          compacta
          rotulo="Escolha o arquivo ou solte aqui"
          detalhe="PDF, planilha ou outro documento."
          aceita="*/*"
          estado={envio}
          aoEscolher={(arquivo) => void enviar(arquivo)}
        />
      ) : null}
    </div>
  );
}
