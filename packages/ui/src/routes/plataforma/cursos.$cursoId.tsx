import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import {
  cursoIdSchema,
  type AulaEditor,
  type DadosCurso,
  type ModuloEditor,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/plataforma/cursos/$cursoId")({
  loader: async ({ context: { cliente }, params }) => {
    const cursoId = cursoIdSchema.parse(params.cursoId);
    const [cursos, jornadas, modulos] = await Promise.all([
      comPrazo(120_000, "Prazo dos cursos excedido", (signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo das jornadas excedido", (signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
      comPrazo(120_000, "Prazo dos módulos excedido", (signal) =>
        cliente.conteudoGestao.listarModulos({ cursoId }, { signal }),
      ),
    ]);
    const curso = cursos.find((item) => item.id === cursoId);
    if (curso === undefined) throw new Error("Curso não encontrado");
    const aulas = await Promise.all(
      modulos.map(async (modulo) => ({
        moduloId: modulo.id,
        itens: await comPrazo(120_000, "Prazo das aulas excedido", (signal) =>
          cliente.conteudoGestao.listarAulas(
            { moduloId: modulo.id },
            { signal },
          ),
        ),
      })),
    );
    return { curso, jornadas, modulos, aulas };
  },
  component: Curso,
});

function Curso() {
  const { curso, jornadas, modulos, aulas } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const [dados, setDados] = useState<DadosCurso>(curso.rascunho);
  const [objetivos, setObjetivos] = useState(
    curso.rascunho.objetivos.join("\n"),
  );
  const [salvos, setSalvos] = useState<DadosCurso>(curso.rascunho);
  const [nomeModulo, setNomeModulo] = useState("");
  const emOperacao = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const alterado =
    JSON.stringify({ ...dados, objetivos: objetivos.split("\n") }) !==
    JSON.stringify(salvos);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
      const entrada = { ...dados, objetivos: objetivos.split("\n") };
      const atualizado = await comPrazo(
        120_000,
        "Prazo de salvamento excedido; confira o rascunho antes de repetir",
        (signal) =>
          cliente.conteudoGestao.editarCurso(
            { cursoId: curso.id, dados: entrada },
            { signal },
          ),
      );
      setDados(atualizado.rascunho);
      setObjetivos(atualizado.rascunho.objetivos.join("\n"));
      setSalvos(atualizado.rascunho);
      setMensagem("Rascunho salvo.");
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  async function publicar() {
    if (emOperacao.current || alterado) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    try {
      await comPrazo(
        120_000,
        "Prazo de publicação excedido; confira o curso antes de repetir",
        (signal) =>
          cliente.conteudoGestao.publicarCurso(
            { cursoId: curso.id },
            { signal },
          ),
      );
      await router.invalidate();
      setMensagem("Curso publicado.");
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  async function criarModulo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    try {
      await comPrazo(
        120_000,
        "Prazo de criação excedido; confira os módulos antes de repetir",
        (signal) =>
          cliente.conteudoGestao.criarModulo(
            { cursoId: curso.id, dados: { titulo: nomeModulo } },
            { signal },
          ),
      );
      await router.invalidate();
      setNomeModulo("");
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  async function mover(modulo: ModuloEditor, direcao: -1 | 1) {
    if (emOperacao.current) return;
    const ordenados = [...modulos].sort((a, b) => a.posicao - b.posicao);
    const origem = ordenados.findIndex((item) => item.id === modulo.id);
    const destino = origem + direcao;
    const vizinho = ordenados[destino];
    if (vizinho === undefined) return;
    emOperacao.current = true;
    ordenados[origem] = vizinho;
    ordenados[destino] = modulo;
    setOcupado(true);
    setErro(null);
    try {
      await comPrazo(
        120_000,
        "Prazo de reordenação excedido; confira a ordem antes de repetir",
        (signal) =>
          cliente.conteudoGestao.reordenarModulos(
            { cursoId: curso.id, ids: ordenados.map((item) => item.id) },
            { signal },
          ),
      );
      await router.invalidate();
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  async function moverAula(
    modulo: ModuloEditor,
    aula: AulaEditor,
    direcao: -1 | 1,
  ) {
    if (emOperacao.current) return;
    const grupo = aulas.find((item) => item.moduloId === modulo.id);
    if (grupo === undefined)
      throw new Error("Aulas do módulo não foram carregadas");
    const ordenadas = [...grupo.itens].sort((a, b) => a.posicao - b.posicao);
    const origem = ordenadas.findIndex((item) => item.id === aula.id);
    const destino = origem + direcao;
    const vizinha = ordenadas[destino];
    if (vizinha === undefined) return;
    ordenadas[origem] = vizinha;
    ordenadas[destino] = aula;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    try {
      await comPrazo(
        120_000,
        "Prazo de reordenação excedido; confira a ordem antes de repetir",
        (signal) =>
          cliente.conteudoGestao.reordenarAulas(
            { moduloId: modulo.id, ids: ordenadas.map((item) => item.id) },
            { signal },
          ),
      );
      await router.invalidate();
    } catch (falha) {
      if (!(falha instanceof Error)) throw falha;
      setErro(falha);
    } finally {
      emOperacao.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-titulo-2">{curso.rascunho.titulo}</h1>
      {erro === null ? null : <p role="alert">{erro.message}</p>}
      {mensagem === "" ? null : <p role="status">{mensagem}</p>}
      <Card>
        <h2 className="text-titulo-3">Dados do curso</h2>
        <form onSubmit={(e) => void salvar(e)}>
          <fieldset disabled={ocupado} className="flex flex-col gap-4">
            <Label htmlFor="curso-titulo">Título</Label>
            <Input
              id="curso-titulo"
              required
              value={dados.titulo}
              onChange={(e) => setDados({ ...dados, titulo: e.target.value })}
            />
            <Label htmlFor="curso-subtitulo">Subtítulo</Label>
            <Input
              id="curso-subtitulo"
              required
              value={dados.subtitulo}
              onChange={(e) =>
                setDados({ ...dados, subtitulo: e.target.value })
              }
            />
            <Label htmlFor="curso-descricao">Descrição</Label>
            <Textarea
              id="curso-descricao"
              required
              value={dados.descricao}
              onChange={(e) =>
                setDados({ ...dados, descricao: e.target.value })
              }
            />
            <Label htmlFor="curso-objetivos">Objetivos, um por linha</Label>
            <Textarea
              id="curso-objetivos"
              required
              value={objetivos}
              onChange={(e) => setObjetivos(e.target.value)}
            />
            <Label htmlFor="curso-duracao">Duração em minutos</Label>
            <Input
              id="curso-duracao"
              type="number"
              min="1"
              required
              value={dados.duracaoMinutos}
              onChange={(e) =>
                setDados({ ...dados, duracaoMinutos: Number(e.target.value) })
              }
            />
            <Label htmlFor="curso-jornada">Jornada</Label>
            <select
              id="curso-jornada"
              value={dados.jornadaId}
              onChange={(e) => {
                const jornada = jornadas.find(
                  (item) => item.id === e.target.value,
                );
                if (jornada !== undefined)
                  setDados({ ...dados, jornadaId: jornada.id });
              }}
            >
              {jornadas.map((jornada) => (
                <option key={jornada.id} value={jornada.id}>
                  {jornada.nome}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={!alterado}>
                Salvar rascunho
              </Button>
              <Button
                type="button"
                disabled={alterado}
                onClick={() => void publicar()}
              >
                Publicar curso
              </Button>
            </div>
            {alterado ? <p>Salve as alterações antes de publicar.</p> : null}
          </fieldset>
        </form>
      </Card>
      <section className="flex flex-col gap-4">
        <h2 className="text-titulo-3">Módulos e aulas</h2>
        {[...modulos]
          .sort((a, b) => a.posicao - b.posicao)
          .map((modulo, indice) => (
            <Card key={modulo.id}>
              <h3 className="font-bold">{modulo.titulo}</h3>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  disabled={ocupado || indice === 0}
                  onClick={() => void mover(modulo, -1)}
                >
                  Subir
                </Button>
                <Button
                  variant="outline"
                  disabled={ocupado || indice === modulos.length - 1}
                  onClick={() => void mover(modulo, 1)}
                >
                  Descer
                </Button>
              </div>
              <ul>
                {aulas
                  .filter((item) => item.moduloId === modulo.id)
                  .flatMap((item) =>
                    [...item.itens]
                      .sort((a, b) => a.posicao - b.posicao)
                      .map((aula, indiceAula, ordenadas) => (
                        <li
                          key={aula.id}
                          className="flex flex-wrap items-center gap-3"
                        >
                          <span>{aula.rascunho.titulo}</span>
                          <Button
                            variant="outline"
                            disabled={ocupado || indiceAula === 0}
                            onClick={() => void moverAula(modulo, aula, -1)}
                          >
                            Subir aula
                          </Button>
                          <Button
                            variant="outline"
                            disabled={
                              ocupado || indiceAula === ordenadas.length - 1
                            }
                            onClick={() => void moverAula(modulo, aula, 1)}
                          >
                            Descer aula
                          </Button>
                        </li>
                      )),
                  )}
              </ul>
            </Card>
          ))}
        <form
          onSubmit={(e) => void criarModulo(e)}
          className="flex flex-col gap-3"
        >
          <Label htmlFor="novo-modulo">Novo módulo</Label>
          <Input
            id="novo-modulo"
            required
            disabled={ocupado}
            value={nomeModulo}
            onChange={(e) => setNomeModulo(e.target.value)}
          />
          <Button type="submit" disabled={ocupado}>
            Criar módulo
          </Button>
        </form>
      </section>
    </div>
  );
}
