import {
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { useBlocker } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";

import {
  blocoIdSchema,
  contentTypeSchema,
  nomeArquivoSchema,
  type ArquivoMidiaId,
  type AulaEditor,
  type BlocoAulaPersistido,
  type ClienteContrato,
  type DadosAula,
  type PedirUrlUploadSaida,
  type TipoMidia,
  type VersaoConteudoId,
} from "@mind/contrato";

import { EditorTexto } from "@/componentes/editor-texto";
import { IndexacaoNoTutor } from "@/componentes/indexacao-no-tutor";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import { comPrazo, PrazoVencido } from "@/lib/prazo";
import {
  executarNaTela,
  resultadoDe,
  type Resultado,
} from "@/lib/operacao-tela";

class TipoArquivoNaoIdentificado extends Error {
  constructor() {
    super(
      "Não foi possível identificar o tipo do arquivo. Escolha um arquivo com tipo reconhecido pelo navegador.",
    );
  }
}

export function EditorAula({
  aula,
  cliente,
  enviarUpload,
  aoFechar,
  aoSalvar,
  aoPublicar,
  publicacaoConfirmada,
  versaoPublicadaId,
}: {
  aula: AulaEditor;
  cliente: ClienteContrato;
  enviarUpload: (
    pedido: PedirUrlUploadSaida,
    arquivo: Blob,
    signal: AbortSignal,
  ) => Promise<Response>;
  aoFechar: () => void;
  aoSalvar: (atualizada: AulaEditor) => void;
  aoPublicar: (versaoId: VersaoConteudoId) => void;
  publicacaoConfirmada: boolean;
  versaoPublicadaId: VersaoConteudoId | null;
}) {
  const { id: _id, ...dadosIniciais } = aula.rascunho;
  const [dados, setDados] = useState<DadosAula>(dadosIniciais);
  const [salvos, setSalvos] = useState<DadosAula>(dadosIniciais);
  const [tipoBloco, setTipoBloco] =
    useState<BlocoAulaPersistido["tipo"]>("texto");
  const [arquivoNovo, setArquivoNovo] = useState<File | null>(null);
  const [legendaNova, setLegendaNova] = useState<File | null>(null);
  const [selecao, setSelecao] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [anuncioBlocos, setAnuncioBlocos] = useState({
    sequencia: 0,
    mensagem: "",
  });
  const focoBloco = useRef<string | null>(null);
  const tituloEditor = useRef<HTMLHeadingElement>(null);
  const operacao = useRef(false);
  useLayoutEffect(() => {
    tituloEditor.current?.focus();
  }, []);
  useLayoutEffect(() => {
    if (focoBloco.current !== null) {
      document.getElementById(focoBloco.current)?.focus();
      focoBloco.current = null;
    }
  }, [dados.blocos]);
  const alterado = JSON.stringify(dados) !== JSON.stringify(salvos);
  const arquivosPendentes = arquivoNovo !== null || legendaNova !== null;
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      ((alterado || arquivosPendentes) &&
        !window.confirm("Descartar as alterações não salvas?")),
    enableBeforeUnload: ocupado || alterado || arquivosPendentes,
  });

  function substituir(bloco: BlocoAulaPersistido) {
    setDados((atual) => ({
      ...atual,
      blocos: atual.blocos.map((item) => (item.id === bloco.id ? bloco : item)),
    }));
  }

  function receberArquivo(
    evento: DragEvent<HTMLElement>,
    receber: (arquivo: File) => void,
  ) {
    evento.preventDefault();
    evento.stopPropagation();
    if (operacao.current) return;
    const arquivos = evento.dataTransfer.files;
    if (arquivos.length !== 1) {
      setErro(new Error("Arraste um arquivo por vez."));
      return;
    }
    const arquivo = arquivos.item(0);
    if (arquivo === null) {
      setErro(new Error("Não foi possível ler o arquivo arrastado."));
      return;
    }
    setErro(null);
    receber(arquivo);
  }

  function eLegenda(arquivo: File) {
    return (
      arquivo.type === "text/vtt" || arquivo.name.toLowerCase().endsWith(".vtt")
    );
  }

  /**
   * Reserva, envia e confirma um arquivo. Toda falha volta como valor, com a
   * causa original: o tipo que o navegador não identificou, o HTTP do envio,
   * o prazo ou o erro do contrato.
   */
  async function enviarArquivo(
    arquivo: File,
    tipo: TipoMidia,
  ): Promise<Resultado<ArquivoMidiaId>> {
    const nomeArquivo = nomeArquivoSchema.parse(arquivo.name);
    const tipoIdentificado =
      tipo === "transcricao" && eLegenda(arquivo) ? "text/vtt" : arquivo.type;
    if (tipoIdentificado === "") {
      return { ok: false, falha: new TipoArquivoNaoIdentificado() };
    }
    const contentType = contentTypeSchema.parse(tipoIdentificado);
    const envio = await resultadoDe(() =>
      comPrazo(
        120_000,
        "Prazo de envio de mídia excedido",
        async (signal): Promise<Resultado<ArquivoMidiaId>> => {
          const pedido = await cliente.midia.pedirUrlUpload(
            { nomeArquivo, contentType, escopo: "catalogo" },
            { signal },
          );
          const resposta = await enviarUpload(pedido, arquivo, signal);
          if (!resposta.ok) {
            return {
              ok: false,
              falha: new Error(
                `Falha no envio de mídia: HTTP ${resposta.status}`,
                {
                  cause: resposta,
                },
              ),
            };
          }
          const registro = await cliente.midia.confirmarUpload(
            {
              arquivoId: pedido.arquivoId,
              nomeArquivo,
              escopo: "catalogo",
              tipo,
              tamanhoBytes: arquivo.size,
              duracaoSegundos: null,
            },
            { signal },
          );
          return { ok: true, valor: registro.id };
        },
      ),
    );
    return envio.ok ? envio.valor : envio;
  }

  async function anexar(
    arquivo: File,
    tipo: TipoMidia,
    aplicar: (id: ArquivoMidiaId) => void,
  ) {
    if (operacao.current) return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const envio = await enviarArquivo(arquivo, tipo);
        if (!envio.ok) {
          setErro(envio.falha);
          return;
        }
        aplicar(envio.valor);
        setMensagem("Arquivo enviado e confirmado.");
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        operacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function adicionar() {
    if (operacao.current) return;
    const id = blocoIdSchema.parse(crypto.randomUUID());
    let bloco: BlocoAulaPersistido;
    switch (tipoBloco) {
      case "texto":
      case "aplique":
        bloco = {
          id,
          tipo: tipoBloco,
          conteudo: [{ tipo: "paragrafo", trechos: [] }],
        };
        break;
      case "video":
      case "imagem":
      case "material": {
        if (
          arquivoNovo === null ||
          (tipoBloco === "video" && legendaNova === null)
        ) {
          setErro(new Error("Selecione os arquivos necessários para o bloco."));
          return;
        }
        operacao.current = true;
        setOcupado(true);
        setErro(null);
        setMensagem("");
        let etapaVideo: "video" | "legenda" = "video";
        const falhar = (falha: Error) => {
          let motivo = "";
          if (falha instanceof TipoArquivoNaoIdentificado) {
            motivo = ` ${falha.message}`;
          } else if (falha instanceof PrazoVencido) {
            motivo =
              " O prazo de espera do navegador terminou; o resultado remoto pode ainda estar em andamento.";
          } else if (falha.cause instanceof Response) {
            motivo = ` O envio retornou HTTP ${falha.cause.status}; informe esse código ao suporte.`;
          } else if (falha instanceof ORPCError && falha.defined) {
            switch (falha.code) {
              case "NAO_AUTENTICADO":
                motivo = " Sessão não autenticada; entre novamente.";
                break;
              case "SEM_PERMISSAO":
                motivo = " Sem permissão; solicite acesso à plataforma.";
                break;
              case "ENTRADA_INVALIDA":
                motivo = " Entrada inválida; confira o arquivo selecionado.";
                break;
              case "NAO_ENCONTRADO":
                motivo = " Recurso não encontrado; informe o suporte.";
                break;
              case "CONFLITO":
                motivo = " Conflito na operação; informe o suporte.";
                break;
            }
          }
          setErro(
            tipoBloco === "video"
              ? new Error(
                  (etapaVideo === "video"
                    ? "A etapa de envio e confirmação do vídeo não foi concluída pelo editor. O bloco não foi adicionado."
                    : "O vídeo foi confirmado. A etapa de envio e confirmação da legenda não foi concluída pelo editor. O bloco não foi adicionado.") +
                    motivo,
                  { cause: falha },
                )
              : falha,
          );
        };
        await executarNaTela(
          async () => {
            if (tipoBloco === "video") {
              if (legendaNova === null) {
                falhar(new Error("Selecione a legenda."));
                return;
              }
              const video = await enviarArquivo(arquivoNovo, "video");
              if (!video.ok) {
                falhar(video.falha);
                return;
              }
              etapaVideo = "legenda";
              const legenda = await enviarArquivo(legendaNova, "transcricao");
              if (!legenda.ok) {
                falhar(legenda.falha);
                return;
              }
              bloco = {
                id,
                tipo: "video",
                arquivoId: video.valor,
                legendaId: legenda.valor,
                duracaoSegundos: 0,
              };
            } else if (tipoBloco === "imagem") {
              const imagem = await enviarArquivo(arquivoNovo, "imagem");
              if (!imagem.ok) {
                falhar(imagem.falha);
                return;
              }
              bloco = {
                id,
                tipo: "imagem",
                arquivoId: imagem.valor,
                descricao: "",
                legenda: null,
              };
            } else {
              const material = await enviarArquivo(arquivoNovo, "anexo");
              if (!material.ok) {
                falhar(material.falha);
                return;
              }
              bloco = {
                id,
                tipo: "material",
                arquivoId: material.valor,
                titulo: "",
              };
            }
            setDados((atual) => ({
              ...atual,
              blocos: [...atual.blocos, bloco],
            }));
            setArquivoNovo(null);
            setLegendaNova(null);
            setSelecao((atual) => atual + 1);
            setMensagem("Arquivo enviado e confirmado.");
          },
          falhar,
          () => {
            operacao.current = false;
            setOcupado(false);
          },
        );
        return;
      }
      case "citacao":
        bloco = { id, tipo: "citacao", texto: "", autoria: "" };
        break;
      case "reflita":
        bloco = { id, tipo: "reflita", pergunta: "" };
        break;
    }
    setDados((atual) => ({ ...atual, blocos: [...atual.blocos, bloco] }));
  }

  function mover(indice: number, direcao: -1 | 1) {
    const blocos = [...dados.blocos];
    const bloco = blocos[indice];
    const vizinho = blocos[indice + direcao];
    if (bloco === undefined || vizinho === undefined) return;
    blocos[indice] = vizinho;
    blocos[indice + direcao] = bloco;
    focoBloco.current = `bloco-${bloco.id}-titulo`;
    setAnuncioBlocos((anterior) => ({
      sequencia: anterior.sequencia + 1,
      mensagem: `Bloco ${bloco.tipo} movido da posição ${indice + 1} para a posição ${indice + direcao + 1} de ${blocos.length}.`,
    }));
    setDados({ ...dados, blocos });
  }

  function remover(indice: number) {
    const bloco = dados.blocos[indice];
    if (bloco === undefined) return;
    const blocos = dados.blocos.filter((item) => item.id !== bloco.id);
    const proximo =
      indice < blocos.length ? blocos[indice] : blocos[indice - 1];
    focoBloco.current =
      proximo === undefined ? "novo-bloco-tipo" : `bloco-${proximo.id}-titulo`;
    setAnuncioBlocos((anterior) => ({
      sequencia: anterior.sequencia + 1,
      mensagem: `Bloco ${bloco.tipo} removido da posição ${indice + 1}. Restam ${blocos.length} blocos.`,
    }));
    setDados({ ...dados, blocos });
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (operacao.current) return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const atualizado = await comPrazo(
          120_000,
          "O navegador não recebeu resposta do salvamento da aula no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.salvarRascunho(
              { aulaId: aula.id, dados },
              { signal },
            ),
        );
        const { id: _idAtualizado, ...rascunho } = atualizado.rascunho;
        setDados(rascunho);
        setSalvos(rascunho);
        aoSalvar(atualizado);
        setMensagem("Rascunho salvo.");
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        operacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function publicar() {
    if (
      operacao.current ||
      alterado ||
      arquivosPendentes ||
      publicacaoConfirmada
    )
      return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const referencia = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da publicação da aula no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.publicarAula(
              { aulaId: aula.id },
              { signal },
            ),
        );
        aoPublicar(referencia.versaoId);
        setMensagem(`Aula publicada. Versão: ${referencia.versaoId}.`);
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        operacao.current = false;
        setOcupado(false);
      },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Button
        type="button"
        variant="outline"
        disabled={ocupado}
        onClick={() => {
          if (
            (!alterado && !arquivosPendentes) ||
            window.confirm("Descartar as alterações não salvas?")
          )
            aoFechar();
        }}
      >
        Voltar ao curso
      </Button>
      <h1 className="text-titulo-2" tabIndex={-1} ref={tituloEditor}>
        Editor de aula
      </h1>
      <IndexacaoNoTutor
        key={`${aula.id}:${versaoPublicadaId}`}
        cliente={cliente}
        referencia={
          versaoPublicadaId === null
            ? null
            : { aulaId: aula.id, versaoId: versaoPublicadaId }
        }
      />
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {mensagem === "" ? null : <p role="status">{mensagem}</p>}
      <p className="sr-only" role="status" aria-atomic="true">
        <span key={anuncioBlocos.sequencia}>{anuncioBlocos.mensagem}</span>
      </p>
      <form
        onSubmit={(evento) => void salvar(evento)}
        className="flex flex-col gap-6"
      >
        <fieldset disabled={ocupado} className="flex flex-col gap-4">
          <Label htmlFor="editor-aula-titulo">Título</Label>
          <Input
            id="editor-aula-titulo"
            required
            value={dados.titulo}
            onChange={(evento) =>
              setDados({ ...dados, titulo: evento.target.value })
            }
          />
          <Label htmlFor="editor-aula-duracao">Duração em minutos</Label>
          <Input
            id="editor-aula-duracao"
            type="number"
            min="1"
            required
            value={dados.duracaoMinutos}
            onChange={(evento) =>
              setDados({
                ...dados,
                duracaoMinutos: Number(evento.target.value),
              })
            }
          />
          <p>Tipo: {dados.tipo}</p>
          {dados.tipo === "ao_vivo" ? (
            <p>Encontro: {dados.encontro.titulo}</p>
          ) : null}
          {dados.blocos.map((bloco, indice) => (
            <Card
              key={bloco.id}
              onDragOver={(evento) => {
                if (
                  bloco.tipo === "video" ||
                  bloco.tipo === "imagem" ||
                  bloco.tipo === "material"
                )
                  evento.preventDefault();
              }}
              onDrop={(evento) => {
                if (bloco.tipo === "video") {
                  receberArquivo(evento, (arquivo) => {
                    if (eLegenda(arquivo)) {
                      void anexar(arquivo, "transcricao", (legendaId) =>
                        substituir({ ...bloco, legendaId }),
                      );
                    } else {
                      void anexar(arquivo, "video", (arquivoId) =>
                        substituir({ ...bloco, arquivoId }),
                      );
                    }
                  });
                } else if (bloco.tipo === "imagem") {
                  receberArquivo(
                    evento,
                    (arquivo) =>
                      void anexar(arquivo, "imagem", (arquivoId) =>
                        substituir({ ...bloco, arquivoId }),
                      ),
                  );
                } else if (bloco.tipo === "material") {
                  receberArquivo(
                    evento,
                    (arquivo) =>
                      void anexar(arquivo, "anexo", (arquivoId) =>
                        substituir({ ...bloco, arquivoId }),
                      ),
                  );
                }
              }}
            >
              <h2
                id={`bloco-${bloco.id}-titulo`}
                tabIndex={-1}
                className="font-bold"
              >
                Bloco {indice + 1} · {bloco.tipo}
              </h2>
              {bloco.tipo === "texto" || bloco.tipo === "aplique" ? (
                <EditorTexto
                  key={bloco.id}
                  rotulo={`Texto do bloco ${indice + 1}`}
                  valor={bloco.conteudo}
                  desabilitado={ocupado}
                  aoMudar={(conteudo) => substituir({ ...bloco, conteudo })}
                />
              ) : null}
              {bloco.tipo === "video" ? (
                <>
                  <p>Arraste um vídeo ou uma legenda VTT para este bloco.</p>
                  <Label htmlFor={`${bloco.id}-url`}>Substituir vídeo</Label>
                  <Input
                    id={`${bloco.id}-url`}
                    type="file"
                    accept="video/mp4"
                    onChange={(evento) => {
                      const arquivo = evento.target.files?.[0];
                      if (arquivo !== undefined)
                        void anexar(arquivo, "video", (arquivoId) =>
                          substituir({ ...bloco, arquivoId }),
                        );
                      evento.target.value = "";
                    }}
                  />
                  <Label htmlFor={`${bloco.id}-legendas`}>
                    Substituir legendas
                  </Label>
                  <Input
                    id={`${bloco.id}-legendas`}
                    type="file"
                    accept=".vtt,text/vtt"
                    onChange={(evento) => {
                      const arquivo = evento.target.files?.[0];
                      if (arquivo !== undefined)
                        void anexar(arquivo, "transcricao", (legendaId) =>
                          substituir({ ...bloco, legendaId }),
                        );
                      evento.target.value = "";
                    }}
                  />
                  <Label htmlFor={`${bloco.id}-segundos`}>
                    Duração em segundos
                  </Label>
                  <Input
                    id={`${bloco.id}-segundos`}
                    type="number"
                    min="1"
                    required
                    value={bloco.duracaoSegundos}
                    onChange={(evento) =>
                      substituir({
                        ...bloco,
                        duracaoSegundos: Number(evento.target.value),
                      })
                    }
                  />
                </>
              ) : null}
              {bloco.tipo === "imagem" ? (
                <>
                  <p>Arraste uma imagem para este bloco.</p>
                  <Label htmlFor={`${bloco.id}-url`}>Substituir imagem</Label>
                  <Input
                    id={`${bloco.id}-url`}
                    type="file"
                    accept="image/*"
                    onChange={(evento) => {
                      const arquivo = evento.target.files?.[0];
                      if (arquivo !== undefined)
                        void anexar(arquivo, "imagem", (arquivoId) =>
                          substituir({ ...bloco, arquivoId }),
                        );
                      evento.target.value = "";
                    }}
                  />
                  <Label htmlFor={`${bloco.id}-descricao`}>
                    Descrição da imagem
                  </Label>
                  <Input
                    id={`${bloco.id}-descricao`}
                    required
                    value={bloco.descricao}
                    onChange={(evento) =>
                      substituir({ ...bloco, descricao: evento.target.value })
                    }
                  />
                  <Label htmlFor={`${bloco.id}-legenda`}>Legenda</Label>
                  <Input
                    id={`${bloco.id}-legenda`}
                    value={bloco.legenda === null ? "" : bloco.legenda}
                    onChange={(evento) =>
                      substituir({
                        ...bloco,
                        legenda:
                          evento.target.value === ""
                            ? null
                            : evento.target.value,
                      })
                    }
                  />
                </>
              ) : null}
              {bloco.tipo === "citacao" ? (
                <>
                  <Label htmlFor={`${bloco.id}-texto`}>Citação</Label>
                  <Textarea
                    id={`${bloco.id}-texto`}
                    required
                    value={bloco.texto}
                    onChange={(evento) =>
                      substituir({ ...bloco, texto: evento.target.value })
                    }
                  />
                  <Label htmlFor={`${bloco.id}-autoria`}>Autoria</Label>
                  <Input
                    id={`${bloco.id}-autoria`}
                    required
                    value={bloco.autoria}
                    onChange={(evento) =>
                      substituir({ ...bloco, autoria: evento.target.value })
                    }
                  />
                </>
              ) : null}
              {bloco.tipo === "reflita" ? (
                <>
                  <Label htmlFor={`${bloco.id}-pergunta`}>Pergunta</Label>
                  <Textarea
                    id={`${bloco.id}-pergunta`}
                    required
                    value={bloco.pergunta}
                    onChange={(evento) =>
                      substituir({ ...bloco, pergunta: evento.target.value })
                    }
                  />
                </>
              ) : null}
              {bloco.tipo === "material" ? (
                <>
                  <p>Arraste um arquivo para este bloco.</p>
                  <Label htmlFor={`${bloco.id}-titulo`}>
                    Título do material
                  </Label>
                  <Input
                    id={`${bloco.id}-titulo`}
                    required
                    value={bloco.titulo}
                    onChange={(evento) =>
                      substituir({ ...bloco, titulo: evento.target.value })
                    }
                  />
                  <Label htmlFor={`${bloco.id}-url`}>Substituir material</Label>
                  <Input
                    id={`${bloco.id}-url`}
                    type="file"
                    onChange={(evento) => {
                      const arquivo = evento.target.files?.[0];
                      if (arquivo !== undefined)
                        void anexar(arquivo, "anexo", (arquivoId) =>
                          substituir({ ...bloco, arquivoId }),
                        );
                      evento.target.value = "";
                    }}
                  />
                </>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Subir bloco ${indice + 1} · ${bloco.tipo}`}
                  disabled={indice === 0}
                  onClick={() => mover(indice, -1)}
                >
                  Subir
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Descer bloco ${indice + 1} · ${bloco.tipo}`}
                  disabled={indice === dados.blocos.length - 1}
                  onClick={() => mover(indice, 1)}
                >
                  Descer
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Remover bloco ${indice + 1} · ${bloco.tipo}`}
                  onClick={() => remover(indice)}
                >
                  Remover
                </Button>
              </div>
            </Card>
          ))}
          <Label htmlFor="novo-bloco-tipo">Novo bloco</Label>
          <select
            id="novo-bloco-tipo"
            value={tipoBloco}
            onChange={(evento) => {
              const tipo = evento.target.value;
              if (
                tipo === "texto" ||
                tipo === "aplique" ||
                tipo === "video" ||
                tipo === "imagem" ||
                tipo === "citacao" ||
                tipo === "reflita" ||
                tipo === "material"
              ) {
                setTipoBloco(tipo);
                setArquivoNovo(null);
                setLegendaNova(null);
                setSelecao((atual) => atual + 1);
              }
            }}
          >
            <option value="texto">Texto</option>
            <option value="aplique">Aplique</option>
            <option value="video">Vídeo</option>
            <option value="imagem">Imagem</option>
            <option value="citacao">Citação</option>
            <option value="reflita">Reflita</option>
            <option value="material">Material</option>
          </select>
          {tipoBloco === "video" ||
          tipoBloco === "imagem" ||
          tipoBloco === "material" ? (
            <div
              className="flex flex-col gap-4"
              onDragOver={(evento) => evento.preventDefault()}
              onDrop={(evento) =>
                receberArquivo(evento, (arquivo) => {
                  if (tipoBloco === "video" && eLegenda(arquivo))
                    setLegendaNova(arquivo);
                  else setArquivoNovo(arquivo);
                })
              }
            >
              <p>
                Arraste um arquivo por vez para esta área ou escolha pelos
                seletores.
              </p>
              <Label htmlFor="novo-bloco-arquivo">Arquivo do bloco</Label>
              <Input
                key={`arquivo-${selecao}`}
                id="novo-bloco-arquivo"
                type="file"
                onChange={(evento) =>
                  setArquivoNovo(
                    evento.target.files?.[0] === undefined
                      ? null
                      : evento.target.files[0],
                  )
                }
              />
              {arquivoNovo === null ? null : <p>Arquivo: {arquivoNovo.name}</p>}
              {tipoBloco === "video" ? (
                <>
                  <Label htmlFor="novo-bloco-legenda">
                    Arquivo de legendas
                  </Label>
                  <Input
                    key={`legenda-${selecao}`}
                    id="novo-bloco-legenda"
                    type="file"
                    accept=".vtt,text/vtt"
                    onChange={(evento) =>
                      setLegendaNova(
                        evento.target.files?.[0] === undefined
                          ? null
                          : evento.target.files[0],
                      )
                    }
                  />
                  {legendaNova === null ? null : (
                    <p>Legenda: {legendaNova.name}</p>
                  )}
                </>
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setArquivoNovo(null);
                  setLegendaNova(null);
                  setSelecao((atual) => atual + 1);
                }}
              >
                Limpar seleção
              </Button>
            </div>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => void adicionar()}
          >
            Adicionar bloco
          </Button>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!alterado || arquivosPendentes}>
              Salvar rascunho
            </Button>
            <Button
              type="button"
              disabled={alterado || arquivosPendentes || publicacaoConfirmada}
              onClick={() => void publicar()}
            >
              Publicar aula
            </Button>
          </div>
          {arquivosPendentes ? (
            <p>Adicione o bloco ou limpe a seleção antes de salvar.</p>
          ) : null}
          {alterado ? <p>Salve as alterações antes de publicar.</p> : null}
        </fieldset>
      </form>
    </div>
  );
}
