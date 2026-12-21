import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, useBlocker } from "@tanstack/react-router";

import {
  criarSessaoAoVivoSchema,
  duracaoSegundosSchema,
  modalidadeEventoSchema,
  sessaoNoPacote,
  type AulaEditor,
  type CursoEditor,
  type Empresa,
  type EventoAoVivoResumo,
  type Jornada,
  type ModalidadeEvento,
  type SessaoAoVivo,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { formatarDiaEHora } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";
import { executarNaTela } from "@/lib/operacao-tela";

export const Route = createFileRoute("/plataforma/eventos")({
  loader: async ({ context: { cliente } }) => {
    const [empresas, jornadas] = await Promise.all([
      comPrazo(120_000, "Prazo da lista de empresas excedido", (signal) =>
        cliente.empresas.listar(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo da lista de jornadas excedido", (signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    return { empresas, jornadas };
  },
  component: Eventos,
});

function lerDuracao(arquivo: File, signal: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(arquivo);
    const limpar = () => {
      signal.removeEventListener("abort", cancelar);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
    const cancelar = () => {
      limpar();
      reject(signal.reason);
    };
    signal.addEventListener("abort", cancelar, { once: true });
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duracao = video.duration;
      limpar();
      if (!Number.isFinite(duracao)) {
        reject(new Error("O vídeo não informou uma duração finita."));
        return;
      }
      resolve(Math.ceil(duracao));
    };
    video.onerror = () => {
      const causa = video.error;
      limpar();
      reject(
        new Error("Não foi possível ler os metadados do vídeo.", {
          cause: causa,
        }),
      );
    };
    video.src = url;
  });
}

function Eventos() {
  const { empresas, jornadas } = Route.useLoaderData();
  const { cliente, enviarUpload } = Route.useRouteContext();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [jornada, setJornada] = useState<Jornada | null>(null);
  const [agenda, setAgenda] = useState<readonly EventoAoVivoResumo[]>([]);
  const [titulo, setTitulo] = useState("");
  const [inicio, setInicio] = useState("");
  const [duracao, setDuracao] = useState("");
  const [modalidade, setModalidade] = useState<ModalidadeEvento>("online");
  const [local, setLocal] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [etapaUpload, setEtapaUpload] = useState("");
  const emOperacao = useRef(false);
  const [eventoSelecionado, setEventoSelecionado] =
    useState<EventoAoVivoResumo | null>(null);
  const [sessoes, setSessoes] = useState<readonly SessaoAoVivo[]>([]);
  const [cursos, setCursos] = useState<readonly CursoEditor[]>([]);
  const [curso, setCurso] = useState<CursoEditor | null>(null);
  const [aulas, setAulas] = useState<readonly AulaEditor[]>([]);
  const [aula, setAula] = useState<AulaEditor | null>(null);
  const [tituloSessao, setTituloSessao] = useState("");
  const [inicioSessao, setInicioSessao] = useState("");
  const [fimSessao, setFimSessao] = useState("");
  const [modalidadeSessao, setModalidadeSessao] =
    useState<ModalidadeEvento>("online");
  const [sala, setSala] = useState("");
  const [link, setLink] = useState("");
  const sessaoAlterada =
    tituloSessao !== "" ||
    inicioSessao !== "" ||
    fimSessao !== "" ||
    sala !== "" ||
    link !== "" ||
    curso !== null ||
    aula !== null;
  const eventoAlterado =
    titulo !== "" ||
    inicio !== "" ||
    duracao !== "" ||
    local !== "" ||
    jornada !== null;
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      ((sessaoAlterada || eventoAlterado) &&
        !window.confirm("Descartar os dados em edição?")),
    enableBeforeUnload: ocupado || sessaoAlterada || eventoAlterado,
  });

  async function selecionar(alvo: Empresa) {
    if (emOperacao.current) return;
    if (
      (sessaoAlterada || eventoAlterado) &&
      !window.confirm("Descartar os dados em edição?")
    )
      return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    await executarNaTela(
      async () => {
        const eventos = await comPrazo(
          120_000,
          "Prazo da agenda excedido",
          (signal) =>
            cliente.eventosAoVivo.agenda({ empresaId: alvo.id }, { signal }),
        );
        setEmpresa(alvo);
        setAgenda(eventos);
        setEventoSelecionado(null);
        setTituloSessao("");
        setInicioSessao("");
        setFimSessao("");
        setSala("");
        setLink("");
        setCurso(null);
        setAula(null);
        setTitulo("");
        setInicio("");
        setDuracao("");
        setLocal("");
        setJornada(null);
        setMensagem("");
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function abrirEvento(alvo: EventoAoVivoResumo) {
    if (emOperacao.current || empresa === null) return;
    if (sessaoAlterada && !window.confirm("Descartar a sessão em edição?"))
      return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    await executarNaTela(
      async () => {
        const [detalhe, catalogo] = await Promise.all([
          comPrazo(120_000, "Prazo do evento excedido", (signal) =>
            cliente.eventosAoVivo.detalhe(
              { empresaId: empresa.id, eventoId: alvo.id },
              { signal },
            ),
          ),
          comPrazo(120_000, "Prazo do catálogo excedido", (signal) =>
            cliente.conteudoGestao.listarCursos(undefined, { signal }),
          ),
        ]);
        setEventoSelecionado(alvo);
        setSessoes(detalhe.sessoes);
        setCursos(catalogo.filter((item) => item.publicado !== null));
        setCurso(null);
        setAulas([]);
        setAula(null);
        setTituloSessao("");
        setInicioSessao("");
        setFimSessao("");
        setSala("");
        setLink("");
        setMensagem("");
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function selecionarCurso(alvo: CursoEditor) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    await executarNaTela(
      async () => {
        const modulos = await comPrazo(
          120_000,
          "Prazo dos módulos excedido",
          (signal) =>
            cliente.conteudoGestao.listarModulos(
              { cursoId: alvo.id },
              { signal },
            ),
        );
        const grupos = await Promise.all(
          modulos.map((modulo) =>
            comPrazo(120_000, "Prazo das aulas excedido", (signal) =>
              cliente.conteudoGestao.listarAulas(
                { moduloId: modulo.id },
                { signal },
              ),
            ),
          ),
        );
        setCurso(alvo);
        setAulas(grupos.flat().filter((item) => item.publicada !== null));
        setAula(null);
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function criarSessao(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      emOperacao.current ||
      empresa === null ||
      eventoSelecionado === null ||
      curso === null ||
      curso.publicado === null ||
      aula === null
    )
      return;
    const publicado = curso.publicado;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const dados = criarSessaoAoVivoSchema.parse({
          empresaId: empresa.id,
          eventoId: eventoSelecionado.id,
          titulo: tituloSessao,
          inicio: new Date(inicioSessao).toISOString(),
          fim: new Date(fimSessao).toISOString(),
          jornadaId: publicado.jornadaId,
          cursoId: curso.id,
          aulaId: aula.id,
          modalidade: modalidadeSessao,
          sala: modalidadeSessao === "online" ? null : sala,
          link: modalidadeSessao === "presencial" ? null : link,
        });
        const criada = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da criação da sessão no prazo; o resultado remoto permanece desconhecido.",
          (signal) => cliente.eventosAoVivo.criarSessao(dados, { signal }),
        );
        setSessoes((atuais) => [...atuais, criada]);
        setTituloSessao("");
        setInicioSessao("");
        setFimSessao("");
        setSala("");
        setLink("");
        setCurso(null);
        setAulas([]);
        setAula(null);
        setMensagem(
          `Sessão ${criada.titulo} criada para ${eventoSelecionado.titulo}.`,
        );
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function anexarGravacao(
    arquivo: File,
    alvoEmpresa: Empresa,
    alvoEvento: EventoAoVivoResumo,
    alvoSessao: SessaoAoVivo,
  ) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    const alvo = `${alvoEmpresa.nome} · ${alvoEvento.titulo} · ${alvoSessao.titulo}`;
    let etapa = "leitura da duração";
    let resultadoConfirmado = "";
    const mostrarEtapa = (proxima: string) => {
      etapa = proxima;
      setEtapaUpload(`${proxima} · ${alvo}`);
    };
    const falhar = (falha: Error) => {
      setErro(falha);
      setMensagem(
        `Espera encerrada na etapa de ${etapa} · ${alvo}. ${resultadoConfirmado}`,
      );
    };
    await executarNaTela(
      async () => {
        mostrarEtapa("leitura da duração");
        const duracao = duracaoSegundosSchema.parse(
          await comPrazo(
            30_000,
            "Prazo de leitura da duração do vídeo excedido",
            (signal) => lerDuracao(arquivo, signal),
          ),
        );
        mostrarEtapa("reserva de upload");
        const reserva = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da reserva em 2 minutos; o resultado remoto permanece desconhecido.",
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
        resultadoConfirmado = "Reserva de mídia confirmada.";
        mostrarEtapa("envio da gravação");
        const resposta = await comPrazo(
          1_800_000,
          "O navegador não recebeu resposta do envio em 30 minutos; o resultado remoto permanece desconhecido.",
          (signal) => enviarUpload(reserva, arquivo, signal),
        );
        if (!resposta.ok) {
          falhar(
            new Error(
              `O envio da gravação falhou com HTTP ${resposta.status}.`,
              { cause: resposta },
            ),
          );
          return;
        }
        resultadoConfirmado = "Envio da gravação confirmado pelo transporte.";
        mostrarEtapa("confirmação da gravação");
        const confirmado = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da confirmação em 2 minutos; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.midia.confirmarUpload(
              {
                arquivoId: reserva.arquivoId,
                nomeArquivo: arquivo.name,
                escopo: "catalogo",
                tipo: "video",
                tamanhoBytes: arquivo.size,
                duracaoSegundos: duracao,
              },
              { signal },
            ),
        );
        resultadoConfirmado =
          "Mídia confirmada; anexação ainda sem confirmação.";
        mostrarEtapa("anexação da gravação");
        const atualizada = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da anexação em 2 minutos; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.eventosAoVivo.anexarGravacao(
              {
                empresaId: alvoEmpresa.id,
                sessaoId: alvoSessao.id,
                arquivoId: confirmado.id,
              },
              { signal },
            ),
        );
        setSessoes((atuais) =>
          atuais.map((item) => (item.id === atualizada.id ? atualizada : item)),
        );
        setMensagem(`Gravação anexada · ${alvo}`);
      },
      falhar,
      () => {
        setEtapaUpload("");
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  async function criar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current || empresa === null || jornada === null) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const evento = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da criação do evento no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.eventosAoVivo.criarEvento(
              {
                empresaId: empresa.id,
                jornadaId: jornada.id,
                titulo,
                inicio: new Date(inicio).toISOString(),
                duracaoMinutos: Number(duracao),
                modalidade,
                local,
              },
              { signal },
            ),
        );
        setAgenda((atual) => [...atual, evento]);
        setTitulo("");
        setInicio("");
        setDuracao("");
        setLocal("");
        setJornada(null);
        setMensagem(`Evento ${evento.titulo} criado para ${empresa.nome}.`);
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        emOperacao.current = false;
        setOcupado(false);
      },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-titulo-2">Eventos</h1>
      <Label htmlFor="empresa-eventos">Empresa</Label>
      <select
        id="empresa-eventos"
        disabled={ocupado}
        value={empresa === null ? "" : empresa.id}
        onChange={(e) => {
          const alvo = empresas.find((item) => item.id === e.target.value);
          if (alvo !== undefined) void selecionar(alvo);
        }}
      >
        <option value="">Escolha a empresa</option>
        {empresas.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nome}
          </option>
        ))}
      </select>
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {mensagem === "" ? null : <p role="status">{mensagem}</p>}
      {etapaUpload === "" ? null : <p role="status">{etapaUpload}</p>}
      {empresa === null ? null : (
        <>
          <section className="flex flex-col gap-4">
            <h2 className="text-titulo-3">Agenda de {empresa.nome}</h2>
            {agenda.length === 0 ? <p>Nenhum evento na agenda.</p> : null}
            {agenda.map((evento) => (
              <Card key={evento.id}>
                <h3 className="font-bold">{evento.titulo}</h3>
                <p>
                  {formatarDiaEHora(evento.inicio)} · {evento.local}
                </p>
                <Button
                  variant="outline"
                  disabled={ocupado}
                  onClick={() => void abrirEvento(evento)}
                >
                  Ver sessões
                </Button>
              </Card>
            ))}
          </section>
          {eventoSelecionado === null ? null : (
            <section className="flex flex-col gap-4">
              <h2 className="text-titulo-3">
                Sessões · {eventoSelecionado.titulo}
              </h2>
              {sessoes.length === 0 ? <p>Nenhuma sessão cadastrada.</p> : null}
              {sessoes.map((item) => (
                <Card key={item.id}>
                  <p className="font-bold">{item.titulo}</p>
                  <p>
                    {formatarDiaEHora(item.inicio)} · {item.modalidade}
                  </p>
                  <p>
                    {item.gravacaoId === null
                      ? "Sem gravação"
                      : "Gravação anexada"}
                  </p>
                  <div
                    className="flex flex-col gap-2"
                    onDragOver={(e) => {
                      e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const arquivo = e.dataTransfer.files.item(0);
                      if (arquivo !== null && !emOperacao.current)
                        void anexarGravacao(
                          arquivo,
                          empresa,
                          eventoSelecionado,
                          item,
                        );
                    }}
                  >
                    <Label htmlFor={`gravacao-${item.id}`}>
                      Escolher ou arrastar gravação MP4
                    </Label>
                    <Input
                      id={`gravacao-${item.id}`}
                      type="file"
                      accept="video/mp4"
                      disabled={ocupado}
                      onChange={(e) => {
                        const arquivos = e.currentTarget.files;
                        const arquivo =
                          arquivos === null ? null : arquivos.item(0);
                        e.currentTarget.value = "";
                        if (arquivo !== null)
                          void anexarGravacao(
                            arquivo,
                            empresa,
                            eventoSelecionado,
                            item,
                          );
                      }}
                    />
                  </div>
                </Card>
              ))}
              <Card>
                <h3 className="font-bold">Criar sessão</h3>
                <form onSubmit={(e) => void criarSessao(e)}>
                  <fieldset disabled={ocupado} className="flex flex-col gap-4">
                    <Label htmlFor="sessao-titulo">Título</Label>
                    <Input
                      id="sessao-titulo"
                      required
                      value={tituloSessao}
                      onChange={(e) => setTituloSessao(e.target.value)}
                    />
                    <Label htmlFor="sessao-inicio">Início</Label>
                    <Input
                      id="sessao-inicio"
                      type="datetime-local"
                      required
                      value={inicioSessao}
                      onChange={(e) => setInicioSessao(e.target.value)}
                    />
                    <Label htmlFor="sessao-fim">Fim</Label>
                    <Input
                      id="sessao-fim"
                      type="datetime-local"
                      required
                      value={fimSessao}
                      onChange={(e) => setFimSessao(e.target.value)}
                    />
                    <Label htmlFor="sessao-curso">Curso publicado</Label>
                    <select
                      id="sessao-curso"
                      required
                      value={curso === null ? "" : curso.id}
                      onChange={(e) => {
                        const escolhido = cursos.find(
                          (item) => item.id === e.target.value,
                        );
                        if (escolhido !== undefined)
                          void selecionarCurso(escolhido);
                      }}
                    >
                      <option value="">Escolha o curso</option>
                      {cursos.map((item) =>
                        item.publicado === null ? null : (
                          <option key={item.id} value={item.id}>
                            {item.publicado.titulo} ·{" "}
                            {sessaoNoPacote(empresa.pacote, {
                              cursoId: item.id,
                              jornadaId: item.publicado.jornadaId,
                            })
                              ? "No pacote"
                              : "Fora do pacote"}
                          </option>
                        ),
                      )}
                    </select>
                    <Label htmlFor="sessao-aula">Aula publicada</Label>
                    <select
                      id="sessao-aula"
                      required
                      value={aula === null ? "" : aula.id}
                      onChange={(e) => {
                        const escolhida = aulas.find(
                          (item) => item.id === e.target.value,
                        );
                        if (escolhida !== undefined) setAula(escolhida);
                      }}
                    >
                      <option value="">Escolha a aula</option>
                      {aulas.map((item) =>
                        item.publicada === null ? null : (
                          <option key={item.id} value={item.id}>
                            {item.publicada.titulo}
                          </option>
                        ),
                      )}
                    </select>
                    <Label htmlFor="sessao-modalidade">Modalidade</Label>
                    <select
                      id="sessao-modalidade"
                      value={modalidadeSessao}
                      onChange={(e) =>
                        setModalidadeSessao(
                          modalidadeEventoSchema.parse(e.target.value),
                        )
                      }
                    >
                      <option value="online">Online</option>
                      <option value="presencial">Presencial</option>
                      <option value="hibrido">Híbrido</option>
                    </select>
                    {modalidadeSessao === "online" ? null : (
                      <>
                        <Label htmlFor="sessao-sala">Sala</Label>
                        <Input
                          id="sessao-sala"
                          required
                          value={sala}
                          onChange={(e) => setSala(e.target.value)}
                        />
                      </>
                    )}
                    {modalidadeSessao === "presencial" ? null : (
                      <>
                        <Label htmlFor="sessao-link">Link</Label>
                        <Input
                          id="sessao-link"
                          type="url"
                          required
                          value={link}
                          onChange={(e) => setLink(e.target.value)}
                        />
                      </>
                    )}
                    <Button type="submit">Criar sessão</Button>
                  </fieldset>
                </form>
              </Card>
            </section>
          )}
          <Card>
            <h2 className="text-titulo-3">Criar evento</h2>
            <form onSubmit={(e) => void criar(e)}>
              <fieldset disabled={ocupado} className="flex flex-col gap-4">
                <Label htmlFor="evento-titulo">Título</Label>
                <Input
                  id="evento-titulo"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                />
                <Label htmlFor="evento-jornada">Jornada</Label>
                <select
                  id="evento-jornada"
                  required
                  value={jornada === null ? "" : jornada.id}
                  onChange={(e) => {
                    const alvo = jornadas.find(
                      (item) => item.id === e.target.value,
                    );
                    if (alvo !== undefined) setJornada(alvo);
                  }}
                >
                  <option value="">Escolha a jornada</option>
                  {jornadas.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome}
                    </option>
                  ))}
                </select>
                <Label htmlFor="evento-inicio">Início</Label>
                <Input
                  id="evento-inicio"
                  type="datetime-local"
                  required
                  value={inicio}
                  onChange={(e) => setInicio(e.target.value)}
                />
                <Label htmlFor="evento-duracao">Duração em minutos</Label>
                <Input
                  id="evento-duracao"
                  type="number"
                  min="1"
                  required
                  value={duracao}
                  onChange={(e) => setDuracao(e.target.value)}
                />
                <Label htmlFor="evento-modalidade">Modalidade</Label>
                <select
                  id="evento-modalidade"
                  value={modalidade}
                  onChange={(e) =>
                    setModalidade(modalidadeEventoSchema.parse(e.target.value))
                  }
                >
                  <option value="online">Online</option>
                  <option value="presencial">Presencial</option>
                  <option value="hibrido">Híbrido</option>
                </select>
                <Label htmlFor="evento-local">Local</Label>
                <Input
                  id="evento-local"
                  required
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                />
                <Button type="submit">Criar evento</Button>
              </fieldset>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
