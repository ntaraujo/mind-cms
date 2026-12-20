import { useRef, useState, type FormEvent } from "react";
import { useBlocker } from "@tanstack/react-router";

import {
  blocoIdSchema,
  type AulaEditor,
  type BlocoAula,
  type ClienteContrato,
  type DadosAula,
  type VersaoConteudoId,
} from "@mind/contrato";

import { EditorTexto } from "@/componentes/editor-texto";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import { comPrazo } from "@/lib/prazo";

export function EditorAula({
  aula,
  cliente,
  aoFechar,
  aoSalvar,
  aoPublicar,
  publicacaoConfirmada,
}: {
  aula: AulaEditor;
  cliente: ClienteContrato;
  aoFechar: () => void;
  aoSalvar: (atualizada: AulaEditor) => void;
  aoPublicar: (versaoId: VersaoConteudoId) => void;
  publicacaoConfirmada: boolean;
}) {
  const { id: _id, ...dadosIniciais } = aula.rascunho;
  const [dados, setDados] = useState<DadosAula>(dadosIniciais);
  const [salvos, setSalvos] = useState<DadosAula>(dadosIniciais);
  const [tipoBloco, setTipoBloco] = useState<BlocoAula["tipo"]>("texto");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const operacao = useRef(false);
  const alterado = JSON.stringify(dados) !== JSON.stringify(salvos);
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      (alterado && !window.confirm("Descartar as alterações não salvas?")),
    enableBeforeUnload: ocupado || alterado,
  });

  function substituir(bloco: BlocoAula) {
    setDados((atual) => ({
      ...atual,
      blocos: atual.blocos.map((item) => (item.id === bloco.id ? bloco : item)),
    }));
  }

  function adicionar() {
    const id = blocoIdSchema.parse(crypto.randomUUID());
    let bloco: BlocoAula;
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
        bloco = {
          id,
          tipo: "video",
          url: "",
          legendasUrl: "",
          duracaoSegundos: 0,
        };
        break;
      case "imagem":
        bloco = { id, tipo: "imagem", url: "", descricao: "", legenda: null };
        break;
      case "citacao":
        bloco = { id, tipo: "citacao", texto: "", autoria: "" };
        break;
      case "reflita":
        bloco = { id, tipo: "reflita", pergunta: "" };
        break;
      case "material":
        bloco = { id, tipo: "material", titulo: "", url: "" };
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
    setDados({ ...dados, blocos });
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (operacao.current) return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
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
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      operacao.current = false;
      setOcupado(false);
    }
  }

  async function publicar() {
    if (operacao.current || alterado || publicacaoConfirmada) return;
    operacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
      const referencia = await comPrazo(
        120_000,
        "O navegador não recebeu resposta da publicação da aula no prazo; o resultado remoto permanece desconhecido.",
        (signal) =>
          cliente.conteudoGestao.publicarAula({ aulaId: aula.id }, { signal }),
      );
      aoPublicar(referencia.versaoId);
      setMensagem(`Aula publicada. Versão: ${referencia.versaoId}.`);
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      operacao.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Button
        type="button"
        variant="outline"
        disabled={ocupado}
        onClick={() => {
          if (
            !alterado ||
            window.confirm("Descartar as alterações não salvas?")
          )
            aoFechar();
        }}
      >
        Voltar ao curso
      </Button>
      <h1 className="text-titulo-2">Editor de aula</h1>
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {mensagem === "" ? null : <p role="status">{mensagem}</p>}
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
            <Card key={bloco.id}>
              <h2 className="font-bold">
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
                  <Label htmlFor={`${bloco.id}-url`}>Endereço do vídeo</Label>
                  <Input
                    id={`${bloco.id}-url`}
                    required
                    value={bloco.url}
                    onChange={(evento) =>
                      substituir({ ...bloco, url: evento.target.value })
                    }
                  />
                  <Label htmlFor={`${bloco.id}-legendas`}>
                    Endereço das legendas
                  </Label>
                  <Input
                    id={`${bloco.id}-legendas`}
                    required
                    value={bloco.legendasUrl}
                    onChange={(evento) =>
                      substituir({ ...bloco, legendasUrl: evento.target.value })
                    }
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
                  <Label htmlFor={`${bloco.id}-url`}>Endereço da imagem</Label>
                  <Input
                    id={`${bloco.id}-url`}
                    required
                    value={bloco.url}
                    onChange={(evento) =>
                      substituir({ ...bloco, url: evento.target.value })
                    }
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
                  <Label htmlFor={`${bloco.id}-url`}>
                    Endereço do material
                  </Label>
                  <Input
                    id={`${bloco.id}-url`}
                    required
                    value={bloco.url}
                    onChange={(evento) =>
                      substituir({ ...bloco, url: evento.target.value })
                    }
                  />
                </>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={indice === 0}
                  onClick={() => mover(indice, -1)}
                >
                  Subir
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={indice === dados.blocos.length - 1}
                  onClick={() => mover(indice, 1)}
                >
                  Descer
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setDados({
                      ...dados,
                      blocos: dados.blocos.filter(
                        (item) => item.id !== bloco.id,
                      ),
                    })
                  }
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
              )
                setTipoBloco(tipo);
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
          <Button type="button" variant="outline" onClick={adicionar}>
            Adicionar bloco
          </Button>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!alterado}>
              Salvar rascunho
            </Button>
            <Button
              type="button"
              disabled={alterado || publicacaoConfirmada}
              onClick={() => void publicar()}
            >
              Publicar aula
            </Button>
          </div>
          {alterado ? <p>Salve as alterações antes de publicar.</p> : null}
        </fieldset>
      </form>
    </div>
  );
}
