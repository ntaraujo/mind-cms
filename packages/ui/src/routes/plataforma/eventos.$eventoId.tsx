import { useEffect, useId, useState, type FormEvent } from "react";
import {
  Link,
  createFileRoute,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import { ArrowLeft, Check, Film, LoaderCircle, Plus, X } from "lucide-react";

import {
  eventoAoVivoIdSchema,
  modalidadeEventoSchema,
  sessaoNoPacote,
  type AulaId,
  type ClienteContrato,
  type CriarSessaoAoVivo,
  type CursoId,
  type EmpresaId,
  type JornadaId,
  type EventoAoVivoResumo,
  type ModalidadeEvento,
  type PacoteContratado,
  type SessaoAoVivo,
} from "@mind/contrato";

import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { Badge } from "@/componentes/ui/badge";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { obterEnvioUpload, type EnviarUpload } from "@/contrato/cliente";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { empresaEscolhida, lerEmpresaAlvo } from "@/lib/empresa-alvo";
import { rotuloModalidade } from "@/lib/eventos";
import { formatarDiaEHora, formatarDuracao, formatarHora } from "@/lib/formato";
import { comPrazo, PrazoVencido } from "@/lib/prazo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/eventos/$eventoId")({
  params: {
    parse: (params) => ({
      eventoId: eventoAoVivoIdSchema.parse(params.eventoId),
    }),
    stringify: (params) => ({ eventoId: params.eventoId }),
  },
  validateSearch: lerEmpresaAlvo,
  loaderDeps: ({ search }) => ({ empresa: empresaEscolhida(search) }),
  loader: async ({ context: { cliente, sessao }, params, deps }) => {
    // Sem empresa no endereço, o evento é lido na empresa da própria conta.
    const empresaId = deps.empresa === null ? sessao.empresaId : deps.empresa;
    const [detalhe, cursos, empresas, enviarUpload] = await Promise.all([
      enviarFormulario((signal) =>
        cliente.eventosAoVivo.detalhe(
          deps.empresa === null
            ? { eventoId: params.eventoId }
            : { empresaId: deps.empresa, eventoId: params.eventoId },
          { signal },
        ),
      ),
      lerComPrazo((signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
      lerComPrazo((signal) => cliente.empresas.listar(undefined, { signal })),
      obterEnvioUpload(),
    ]);
    if (!detalhe.ok && detalhe.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!detalhe.ok) throw detalhe.erro;
    const empresa = empresas.find((item) => item.id === empresaId);
    return {
      empresaId,
      // Nome e pacote da empresa dona do evento, para o topo e para a sessão.
      empresa:
        empresa === undefined
          ? null
          : { nome: empresa.nome, pacote: empresa.pacote },
      enviarUpload,
      evento: detalhe.valor,
      // A sessão liga o evento a uma aula publicada de um curso publicado.
      cursos: cursos.flatMap((curso): CursoDaSessao[] =>
        curso.publicado === null
          ? []
          : [
              {
                id: curso.id,
                titulo: curso.publicado.titulo,
                jornadaId: curso.publicado.jornadaId,
              },
            ],
      ),
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined
            ? "Evento · Plataforma · Trilhas"
            : `${loaderData.evento.titulo} · Plataforma · Trilhas`,
      },
    ],
  }),
  component: TelaEvento,
});

export interface CursoDaSessao {
  readonly id: CursoId;
  readonly titulo: string;
  readonly jornadaId: JornadaId;
}

export interface AulaDaSessao {
  readonly id: AulaId;
  readonly titulo: string;
}

/** "2026-12-21T19:30" do campo de data e hora local vira instante ISO. */
const instanteDoCampo = (valor: string) => new Date(valor).toISOString();

/**
 * Prazos do envio da gravação. Ler a duração só abre o começo do arquivo;
 * o envio dos bytes tem prazo largo, para caber uma gravação longa.
 */
const prazoLeituraMs = 30_000;
const prazoEnvioMs = 30 * 60_000;
/**
 * As chamadas ao contrato da anexação usam o prazo de enviarFormulario; sem
 * resposta, a tela diz em que passo o navegador parou de esperar.
 */
const chamarComPrazo = async <T,>(
  semResposta: string,
  chamada: (sinal: AbortSignal) => Promise<T>,
) => {
  const resultado = await enviarFormulario(chamada);
  if (!resultado.ok && resultado.codigo === "SEM_RESPOSTA")
    throw new PrazoVencido(semResposta);
  return resultado;
};

/** A duração vem do próprio arquivo, lida no aparelho antes do envio. */
const lerDuracaoDoVideo = (arquivo: File, sinal: AbortSignal) =>
  new Promise<number>((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const video = document.createElement("video");
    video.preload = "metadata";
    sinal.addEventListener("abort", () => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    });
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (!Number.isFinite(video.duration)) {
        rejeitar(new Error("o arquivo não informa a duração do vídeo"));
        return;
      }
      resolver(Math.round(video.duration));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      rejeitar(new Error("o navegador não conseguiu abrir o vídeo"));
    };
    video.src = url;
  });

type Envio =
  | { readonly fase: "parado" }
  | { readonly fase: "enviando"; readonly passo: string }
  | { readonly fase: "falhou"; readonly motivo: string };

const mensagemDe = (erro: unknown) =>
  erro instanceof Error ? erro.message : String(erro);

/**
 * Sobe o MP4 direto para o armazenamento pela URL assinada, confirma o
 * arquivo na Mídia e anexa à sessão. Cada passo que falha para ali e diz
 * qual foi.
 */
const anexarGravacao = async (
  cliente: ClienteContrato,
  enviarUpload: EnviarUpload,
  empresaId: EmpresaId,
  sessao: SessaoAoVivo,
  arquivo: File,
  avisar: (passo: string) => void,
): Promise<string | null> => {
  avisar("Lendo a duração do vídeo");
  const duracaoSegundos = await comPrazo(
    prazoLeituraMs,
    "O navegador não leu a duração do vídeo em 30 segundos. Nada foi enviado.",
    (sinal) => lerDuracaoDoVideo(arquivo, sinal),
  );
  avisar("Pedindo o endereço de envio");
  const pedido = await chamarComPrazo(
    "O navegador não recebeu resposta do pedido do endereço de envio em 2 minutos e parou de esperar. O vídeo não foi enviado.",
    (signal) =>
      cliente.midia.pedirUrlUpload(
        {
          nomeArquivo: arquivo.name,
          escopo: "catalogo",
          contentType: arquivo.type,
        },
        { signal },
      ),
  );
  if (!pedido.ok)
    return `Não conseguimos o endereço de envio: ${pedido.mensagem}`;
  avisar("Enviando o vídeo");
  let resposta: Response;
  try {
    resposta = await comPrazo(
      prazoEnvioMs,
      "O navegador parou de esperar o envio do vídeo depois de 30 minutos. O vídeo não foi confirmado nem anexado.",
      (sinal) => enviarUpload(pedido.valor, arquivo, sinal),
    );
  } catch (erro) {
    if (erro instanceof PrazoVencido) return erro.message;
    return `Não conseguimos chegar ao armazenamento para enviar o vídeo: ${mensagemDe(erro)}`;
  }
  if (!resposta.ok) {
    return `O armazenamento recusou o vídeo (HTTP ${resposta.status}).`;
  }
  avisar("Confirmando o arquivo");
  const confirmado = await chamarComPrazo(
    "O navegador não recebeu resposta da confirmação do arquivo em 2 minutos e parou de esperar. O vídeo subiu, e o servidor pode ter registrado a confirmação.",
    (signal) =>
      cliente.midia.confirmarUpload(
        {
          arquivoId: pedido.valor.arquivoId,
          nomeArquivo: arquivo.name,
          escopo: "catalogo",
          tipo: "video",
          tamanhoBytes: arquivo.size,
          duracaoSegundos,
        },
        { signal },
      ),
  );
  if (!confirmado.ok) {
    return `O vídeo subiu, mas não foi confirmado: ${confirmado.mensagem}`;
  }
  avisar("Anexando à sessão");
  const anexado = await chamarComPrazo(
    "O navegador não recebeu resposta da anexação à sessão em 2 minutos e parou de esperar. O servidor pode ter anexado a gravação.",
    (signal) =>
      cliente.eventosAoVivo.anexarGravacao(
        { empresaId, sessaoId: sessao.id, arquivoId: confirmado.valor.id },
        { signal },
      ),
  );
  if (!anexado.ok) {
    return `O vídeo foi salvo, mas não foi anexado: ${anexado.mensagem}`;
  }
  return null;
};

function GravacaoDaSessao({ sessao }: { sessao: SessaoAoVivo }) {
  const { cliente } = Route.useRouteContext();
  const { empresaId, enviarUpload } = Route.useLoaderData();
  const router = useRouter();
  const idCampo = useId();
  const [envio, setEnvio] = useState<Envio>({ fase: "parado" });
  const [arrastando, setArrastando] = useState(false);
  // Fica no mesmo lugar antes e depois do envio, para o leitor de tela
  // anunciar cada passo e o fim.
  const [anuncio, setAnuncio] = useState("");
  const regiaoAnuncio = (
    <p role="status" className="sr-only">
      {anuncio}
    </p>
  );

  if (sessao.gravacaoId !== null) {
    return (
      <div className="flex flex-col gap-2">
        {regiaoAnuncio}
        <p className="inline-flex items-center gap-2 text-sm font-bold">
          <span className="grid size-7 place-items-center rounded-redondo bg-check-16">
            <Check aria-hidden className="size-4" />
          </span>
          Gravação anexada
        </p>
      </div>
    );
  }

  const aoEscolher = async (arquivo: File) => {
    setEnvio({ fase: "enviando", passo: "Preparando" });
    setAnuncio("Preparando");
    try {
      const falha = await anexarGravacao(
        cliente,
        enviarUpload,
        empresaId,
        sessao,
        arquivo,
        (passo) => {
          setEnvio({ fase: "enviando", passo });
          setAnuncio(passo);
        },
      );
      if (falha !== null) {
        setAnuncio("");
        setEnvio({ fase: "falhou", motivo: falha });
        return;
      }
    } catch (erro) {
      setAnuncio("");
      setEnvio({
        fase: "falhou",
        motivo:
          erro instanceof PrazoVencido
            ? erro.message
            : `O envio parou: ${mensagemDe(erro)}`,
      });
      return;
    }
    setEnvio({ fase: "parado" });
    await router.invalidate();
    setAnuncio("Gravação anexada");
  };

  return (
    <div className="flex flex-col gap-2">
      {regiaoAnuncio}
      <label
        htmlFor={idCampo}
        onDragOver={(evento) => {
          evento.preventDefault();
          evento.dataTransfer.dropEffect = "copy";
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(evento) => {
          evento.preventDefault();
          setArrastando(false);
          const [arquivo] = evento.dataTransfer.files;
          if (arquivo !== undefined && envio.fase !== "enviando")
            void aoEscolher(arquivo);
        }}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "w-full cursor-pointer sm:w-fit has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-dark",
          arrastando &&
            "border-dashed border-foreground bg-muted outline-3 outline-offset-2 outline-dashed outline-dark",
          envio.fase === "enviando" && "pointer-events-none cursor-progress",
        )}
      >
        {envio.fase === "enviando" ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : (
          <Film aria-hidden />
        )}
        {envio.fase === "enviando" ? (
          envio.passo
        ) : arrastando ? (
          "Solte o vídeo aqui"
        ) : (
          <span>
            Anexar gravação (MP4)
            <span className="hidden sm:inline">: clique ou arraste</span>
          </span>
        )}
        <input
          id={idCampo}
          type="file"
          accept="video/mp4"
          className="sr-only"
          aria-disabled={envio.fase === "enviando"}
          onClick={(evento) => {
            // Durante o envio o campo segue focável, mas não abre outro.
            if (envio.fase === "enviando") evento.preventDefault();
          }}
          onChange={(evento) => {
            const [arquivo] =
              evento.target.files === null ? [] : evento.target.files;
            evento.target.value = "";
            if (arquivo !== undefined && envio.fase !== "enviando")
              void aoEscolher(arquivo);
          }}
        />
      </label>
      {envio.fase === "falhou" ? (
        <p role="alert" className="text-sm font-bold text-destructive">
          {envio.motivo}
        </p>
      ) : null}
    </div>
  );
}

function CartaoSessao({
  sessao,
  cursos,
}: {
  sessao: SessaoAoVivo;
  cursos: readonly CursoDaSessao[];
}) {
  const curso = cursos.find((item) => item.id === sessao.cursoId);
  return (
    <Card asChild>
      <li>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-bold text-muted-foreground">
              {formatarDiaEHora(sessao.inicio)} até {formatarHora(sessao.fim)}
            </p>
            <h3 className="text-lg font-black">{sessao.titulo}</h3>
            <p className="text-sm text-muted-foreground">
              {sessao.sala === null
                ? rotuloModalidade[sessao.modalidade]
                : `${rotuloModalidade[sessao.modalidade]} · ${sessao.sala}`}
              {curso === undefined ? null : ` · ${curso.titulo}`}
            </p>
          </div>
          <Badge variant="outline">{rotuloModalidade[sessao.modalidade]}</Badge>
        </div>
        <GravacaoDaSessao sessao={sessao} />
      </li>
    </Card>
  );
}

type Aulas =
  | { readonly fase: "sem_curso" }
  | { readonly fase: "lendo" }
  | { readonly fase: "pronto"; readonly aulas: readonly AulaDaSessao[] }
  | { readonly fase: "falhou"; readonly motivo: string };

function NovaSessao({
  evento,
  cursos,
  aoFechar,
}: {
  evento: EventoAoVivoResumo;
  cursos: readonly CursoDaSessao[];
  aoFechar: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const { empresaId, empresa } = Route.useLoaderData();
  const router = useRouter();
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [cursoId, setCursoId] = useState("");
  const [aulaId, setAulaId] = useState("");
  const [aulas, setAulas] = useState<Aulas>({ fase: "sem_curso" });
  const foraDoPacote =
    empresa !== null && cursoForaDoPacote(cursos, cursoId, empresa.pacote);
  const [modalidade, setModalidade] = useState<ModalidadeEvento>(
    evento.modalidade,
  );
  const [sala, setSala] = useState("");
  const [link, setLink] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const curso = cursos.find((item) => item.id === cursoId);

  useEffect(() => {
    if (curso === undefined) {
      setAulas({ fase: "sem_curso" });
      return;
    }
    let ativo = true;
    setAulas({ fase: "lendo" });
    setAulaId("");
    const lerAulas = async (): Promise<Aulas> => {
      const modulos = await enviarFormulario((signal) =>
        cliente.conteudoGestao.listarModulos({ cursoId: curso.id }, { signal }),
      );
      if (!modulos.ok)
        return {
          fase: "falhou",
          motivo:
            modulos.codigo === "SEM_RESPOSTA"
              ? modulos.mensagem
              : `Não conseguimos ler as aulas: ${modulos.mensagem}`,
        };
      const listas = await Promise.all(
        modulos.valor.map((modulo) =>
          lerComPrazo((signal) =>
            cliente.conteudoGestao.listarAulas(
              { moduloId: modulo.id },
              { signal },
            ),
          ),
        ),
      );
      return {
        fase: "pronto",
        aulas: listas
          .flat()
          .flatMap((aula): AulaDaSessao[] =>
            aula.publicada === null
              ? []
              : [{ id: aula.id, titulo: aula.publicada.titulo }],
          ),
      };
    };
    lerAulas().then(
      (resultado) => {
        if (ativo) setAulas(resultado);
      },
      (falha: unknown) => {
        if (ativo)
          setAulas({
            fase: "falhou",
            motivo:
              falha instanceof PrazoVencido
                ? falha.message
                : `Não conseguimos ler as aulas: ${mensagemDe(falha)}`,
          });
      },
    );
    return () => {
      ativo = false;
    };
  }, [cliente, curso]);

  const aula =
    aulas.fase === "pronto"
      ? aulas.aulas.find((item) => item.id === aulaId)
      : undefined;

  const montar = (): CriarSessaoAoVivo | string => {
    if (curso === undefined) return "Escolha o curso da sessão.";
    if (aula === undefined) return "Escolha a aula da sessão.";
    if (inicio === "" || fim === "") return "Informe o início e o fim.";
    const dados = {
      empresaId,
      eventoId: evento.id,
      titulo: titulo.trim(),
      inicio: instanteDoCampo(inicio),
      fim: instanteDoCampo(fim),
      jornadaId: curso.jornadaId,
      cursoId: curso.id,
      aulaId: aula.id,
    };
    switch (modalidade) {
      case "online":
        return { ...dados, modalidade, sala: null, link: link.trim() };
      case "presencial":
        return { ...dados, modalidade, sala: sala.trim(), link: null };
      case "hibrido":
        return { ...dados, modalidade, sala: sala.trim(), link: link.trim() };
    }
  };

  const criar = async (formulario: FormEvent<HTMLFormElement>) => {
    formulario.preventDefault();
    if (enviando) return;
    const entrada = montar();
    if (typeof entrada === "string") {
      setErro(entrada);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await enviarFormulario((signal) =>
      cliente.eventosAoVivo.criarSessao(entrada, { signal }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar a sessão", resultado));
      return;
    }
    aoFechar();
    await router.invalidate();
  };

  const temSala = modalidade !== "online";
  const temLink = modalidade !== "presencial";

  return (
    <Card asChild>
      <section aria-labelledby={`${id}-titulo`}>
        <div className="flex items-center justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-titulo-3">
            Nova sessão
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar a nova sessão"
            onClick={aoFechar}
          >
            <X aria-hidden />
          </Button>
        </div>
        <form
          onSubmit={(formulario) => void criar(formulario)}
          className="grid gap-5 md:grid-cols-2"
          noValidate
        >
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor={`${id}-nome`}>Título da sessão</Label>
            <Input
              readOnly={enviando}
              id={`${id}-nome`}
              required
              value={titulo}
              onChange={(campo) => {
                if (enviando) return;
                setTitulo(campo.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-inicio`}>Início</Label>
            <Input
              readOnly={enviando}
              id={`${id}-inicio`}
              type="datetime-local"
              required
              value={inicio}
              onChange={(campo) => {
                if (enviando) return;
                setInicio(campo.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-fim`}>Fim</Label>
            <Input
              readOnly={enviando}
              id={`${id}-fim`}
              type="datetime-local"
              required
              value={fim}
              onChange={(campo) => {
                if (enviando) return;
                setFim(campo.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-curso`}>Curso</Label>
            <select
              id={`${id}-curso`}
              required
              className={classeSelecao}
              value={cursoId}
              onChange={(campo) => {
                if (enviando) return;
                setCursoId(campo.target.value);
              }}
              aria-describedby={foraDoPacote ? `${id}-pacote` : undefined}
            >
              <option value="" disabled>
                Escolha
              </option>
              {empresa === null ? (
                <OpcoesDeCurso cursos={cursos} />
              ) : (
                <GruposDeCurso cursos={cursos} empresa={empresa} />
              )}
            </select>
            {/* Fica na página desde o início, vazio, para o aviso ser anunciado
                quando aparece depois da escolha do curso. */}
            <p
              id={`${id}-pacote`}
              role="status"
              className="text-sm text-muted-foreground empty:sr-only"
            >
              {foraDoPacote && empresa !== null
                ? `Este curso não está no pacote de ${empresa.nome}: os alunos da empresa não verão a sessão.`
                : null}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-aula`}>Aula</Label>
            <select
              id={`${id}-aula`}
              required
              disabled={aulas.fase !== "pronto"}
              className={classeSelecao}
              value={aulaId}
              onChange={(campo) => {
                if (enviando) return;
                setAulaId(campo.target.value);
              }}
              aria-describedby={
                aulas.fase === "falhou" ? `${id}-aulas-erro` : undefined
              }
            >
              <option value="" disabled>
                {aulas.fase === "lendo" ? "Carregando as aulas" : "Escolha"}
              </option>
              {aulas.fase === "pronto"
                ? aulas.aulas.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.titulo}
                    </option>
                  ))
                : null}
            </select>
            {aulas.fase === "falhou" ? (
              <p
                id={`${id}-aulas-erro`}
                role="alert"
                className="text-sm font-bold text-destructive"
              >
                {aulas.motivo}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-modalidade`}>Modalidade</Label>
            <select
              id={`${id}-modalidade`}
              className={classeSelecao}
              value={modalidade}
              onChange={(campo) => {
                if (enviando) return;
                setModalidade(modalidadeEventoSchema.parse(campo.target.value));
              }}
            >
              {modalidadeEventoSchema.options.map((opcao) => (
                <option key={opcao} value={opcao}>
                  {rotuloModalidade[opcao]}
                </option>
              ))}
            </select>
          </div>
          {temSala ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-sala`}>Sala</Label>
              <Input
                readOnly={enviando}
                id={`${id}-sala`}
                required
                value={sala}
                onChange={(campo) => {
                  if (enviando) return;
                  setSala(campo.target.value);
                }}
              />
            </div>
          ) : null}
          {temLink ? (
            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor={`${id}-link`}>Link da sala online</Label>
              <Input
                readOnly={enviando}
                id={`${id}-link`}
                type="url"
                inputMode="url"
                required
                placeholder="https://"
                value={link}
                onChange={(campo) => {
                  if (enviando) return;
                  setLink(campo.target.value);
                }}
              />
            </div>
          ) : null}
          <p
            role="alert"
            className="min-h-6 text-sm font-bold text-coral-escuro md:col-span-2"
          >
            {erro}
          </p>
          <div className="md:col-span-2">
            <Button type="submit" aria-disabled={enviando}>
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              {enviando ? "Criando" : "Criar sessão"}
            </Button>
          </div>
        </form>
      </section>
    </Card>
  );
}

function OpcoesDeCurso({ cursos }: { cursos: readonly CursoDaSessao[] }) {
  return cursos.map((item) => (
    <option key={item.id} value={item.id}>
      {item.titulo}
    </option>
  ));
}

const noPacote = (curso: CursoDaSessao, pacote: PacoteContratado) =>
  sessaoNoPacote(pacote, { jornadaId: curso.jornadaId, cursoId: curso.id });

const cursoForaDoPacote = (
  cursos: readonly CursoDaSessao[],
  cursoId: string,
  pacote: PacoteContratado,
) => {
  const curso = cursos.find((item) => item.id === cursoId);
  return curso !== undefined && !noPacote(curso, pacote);
};

/**
 * Pelo contrato, a sessão de um curso fora do pacote é criada, mas só os
 * alunos de empresas com esse curso no pacote a veem. Os cursos do pacote
 * vêm primeiro.
 */
function GruposDeCurso({
  cursos,
  empresa,
}: {
  cursos: readonly CursoDaSessao[];
  empresa: { readonly nome: string; readonly pacote: PacoteContratado };
}) {
  const dentro = cursos.filter((curso) => noPacote(curso, empresa.pacote));
  const fora = cursos.filter((curso) => !noPacote(curso, empresa.pacote));
  return (
    <>
      {dentro.length > 0 ? (
        <optgroup label={`No pacote de ${empresa.nome}`}>
          <OpcoesDeCurso cursos={dentro} />
        </optgroup>
      ) : null}
      {fora.length > 0 ? (
        <optgroup label="Fora do pacote (os alunos da empresa não verão)">
          <OpcoesDeCurso cursos={fora} />
        </optgroup>
      ) : null}
    </>
  );
}

function TelaEvento() {
  const { evento, cursos, empresaId, empresa } = Route.useLoaderData();
  const [criando, setCriando] = useState(false);
  const sessoes = [...evento.sessoes].sort(
    (a, b) => Date.parse(a.inicio) - Date.parse(b.inicio),
  );

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/plataforma/eventos"
        search={{ empresa: empresaId }}
        className="inline-flex min-h-11 w-fit items-center gap-2 pt-4 text-sm font-bold underline underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Eventos
      </Link>
      <CabecalhoTela
        rotulo={
          empresa === null
            ? undefined
            : `Equipe da plataforma · ${empresa.nome}`
        }
        titulo={evento.titulo}
        acao={
          criando ? null : (
            <Button onClick={() => setCriando(true)}>
              <Plus aria-hidden />
              Nova sessão
            </Button>
          )
        }
      >
        {formatarDiaEHora(evento.inicio)} ·{" "}
        {formatarDuracao(evento.duracaoMinutos)} ·{" "}
        {rotuloModalidade[evento.modalidade]} · {evento.local}
      </CabecalhoTela>

      {criando ? (
        <NovaSessao
          evento={evento}
          cursos={cursos}
          aoFechar={() => setCriando(false)}
        />
      ) : null}

      <section className="flex flex-col gap-4" aria-labelledby="sessoes">
        <h2 id="sessoes" className="text-titulo-3">
          Sessões
        </h2>
        {sessoes.length === 0 ? (
          <EstadoVazio titulo="Nenhuma sessão ainda">
            Cada sessão liga o evento a uma aula e diz onde acontece: sala, link
            ou os dois.
          </EstadoVazio>
        ) : (
          <ul className="flex flex-col gap-3">
            {sessoes.map((sessao) => (
              <CartaoSessao key={sessao.id} sessao={sessao} cursos={cursos} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
