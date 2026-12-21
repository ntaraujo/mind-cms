import { useRef, useState, type FormEvent } from "react";
import { Link, createFileRoute, useBlocker } from "@tanstack/react-router";

import type { Jornada } from "@mind/contrato";

import { DocumentosPlataforma } from "@/componentes/documentos-plataforma";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import { comPrazo } from "@/lib/prazo";
import { executarNaTela } from "@/lib/operacao-tela";

export const Route = createFileRoute("/plataforma/")({
  loader: async ({ context: { cliente } }) => {
    const [cursos, jornadas] = await Promise.all([
      comPrazo(120_000, "Prazo de leitura dos cursos excedido", (signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo de leitura das jornadas excedido", (signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    return { cursos, jornadas };
  },
  component: Cursos,
});

function Cursos() {
  const { cursos: cursosCarregados, jornadas } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const [cursos, setCursos] = useState(cursosCarregados);
  const [jornada, setJornada] = useState<Jornada | null>(null);
  const [titulo, setTitulo] = useState("");
  const [subtitulo, setSubtitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [objetivos, setObjetivos] = useState("");
  const [duracao, setDuracao] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const criando = useRef(false);
  const alterado =
    jornada !== null ||
    titulo !== "" ||
    subtitulo !== "" ||
    descricao !== "" ||
    objetivos !== "" ||
    duracao !== "";
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      (alterado && !window.confirm("Descartar os dados do novo curso?")),
    enableBeforeUnload: ocupado || alterado,
  });

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (criando.current || jornada === null) return;
    criando.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const curso = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da criação no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.criarCurso(
              {
                jornadaId: jornada.id,
                titulo,
                subtitulo,
                descricao,
                objetivos: objetivos.split("\n"),
                duracaoMinutos: Number(duracao),
              },
              { signal },
            ),
        );
        setCursos((atuais) => [...atuais, curso]);
        setJornada(null);
        setTitulo("");
        setSubtitulo("");
        setDescricao("");
        setObjetivos("");
        setDuracao("");
        setMensagem(`Curso ${curso.rascunho.titulo} criado.`);
      },
      (falha) => {
        setErro(falha);
      },
      () => {
        criando.current = false;
        setOcupado(false);
      },
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-titulo-2">Cursos e jornadas</h1>
      {jornadas.map((jornada) => (
        <section key={jornada.id} className="flex flex-col gap-4">
          <h2 className="text-titulo-3">{jornada.nome}</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {cursos
              .filter((curso) => curso.rascunho.jornadaId === jornada.id)
              .map((curso) => (
                <li key={curso.id}>
                  <Card>
                    <h3 className="font-bold">
                      <Link
                        to="/plataforma/cursos/$cursoId"
                        params={{ cursoId: curso.id }}
                      >
                        {curso.rascunho.titulo}
                      </Link>
                    </h3>
                    <p>
                      {curso.publicado === null
                        ? "Rascunho"
                        : JSON.stringify(curso.publicado) ===
                            JSON.stringify(curso.rascunho)
                          ? "Publicado"
                          : "Publicado com alterações no rascunho"}
                    </p>
                  </Card>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <Card>
        <h2 className="text-titulo-3">Criar curso</h2>
        {erro === null ? null : <p role="alert">{erro.message}</p>}
        {mensagem === "" ? null : <p role="status">{mensagem}</p>}
        <form onSubmit={(evento) => void criar(evento)}>
          <fieldset disabled={ocupado} className="flex flex-col gap-4">
            <Label htmlFor="novo-curso-jornada">Jornada</Label>
            <select
              id="novo-curso-jornada"
              required
              value={jornada === null ? "" : jornada.id}
              onChange={(evento) => {
                const escolhida = jornadas.find(
                  (item) => item.id === evento.target.value,
                );
                if (escolhida !== undefined) setJornada(escolhida);
              }}
            >
              <option value="">Escolha a jornada</option>
              {jornadas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
            <Label htmlFor="novo-curso-titulo">Título</Label>
            <Input
              id="novo-curso-titulo"
              required
              value={titulo}
              onChange={(evento) => setTitulo(evento.target.value)}
            />
            <Label htmlFor="novo-curso-subtitulo">Subtítulo</Label>
            <Input
              id="novo-curso-subtitulo"
              required
              value={subtitulo}
              onChange={(evento) => setSubtitulo(evento.target.value)}
            />
            <Label htmlFor="novo-curso-descricao">Descrição</Label>
            <Textarea
              id="novo-curso-descricao"
              required
              value={descricao}
              onChange={(evento) => setDescricao(evento.target.value)}
            />
            <Label htmlFor="novo-curso-objetivos">
              Objetivos, um por linha
            </Label>
            <Textarea
              id="novo-curso-objetivos"
              required
              value={objetivos}
              onChange={(evento) => setObjetivos(evento.target.value)}
            />
            <Label htmlFor="novo-curso-duracao">Duração em minutos</Label>
            <Input
              id="novo-curso-duracao"
              type="number"
              min="1"
              required
              value={duracao}
              onChange={(evento) => setDuracao(evento.target.value)}
            />
            <Button type="submit">Criar curso</Button>
          </fieldset>
        </form>
      </Card>
      <DocumentosPlataforma cliente={cliente} />
    </section>
  );
}
