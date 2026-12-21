import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, notFound, useBlocker } from "@tanstack/react-router";

import {
  blocoIdSchema,
  cursoIdSchema,
  dadosAulaSchema,
  tipoAulaSchema,
  type AulaEditor,
  type DadosCurso,
  type EventoAoVivoResumo,
  type ModuloEditor,
  type TipoAula,
  type VersaoConteudoId,
} from "@mind/contrato";

import { EditorAula } from "@/componentes/editor-aula";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { Textarea } from "@/componentes/ui/textarea";
import { comPrazo } from "@/lib/prazo";
import { executarNaTela } from "@/lib/operacao-tela";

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
    if (curso === undefined) throw notFound();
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
  component: TelaCurso,
});

function TelaCurso() {
  const { cursoId } = Route.useParams();
  return <Curso key={cursoId} />;
}

function Curso() {
  const {
    curso: cursoCarregado,
    jornadas,
    modulos: modulosCarregados,
    aulas: aulasCarregadas,
  } = Route.useLoaderData();
  const { cliente, enviarUpload } = Route.useRouteContext();
  const [curso, setCurso] = useState(cursoCarregado);
  const [modulos, setModulos] = useState(modulosCarregados);
  const [aulas, setAulas] = useState(aulasCarregadas);
  const [dados, setDados] = useState<DadosCurso>(curso.rascunho);
  const [objetivos, setObjetivos] = useState(
    curso.rascunho.objetivos.join("\n"),
  );
  const [salvos, setSalvos] = useState<DadosCurso>(curso.rascunho);
  const [nomeModulo, setNomeModulo] = useState("");
  const [moduloEditado, setModuloEditado] = useState<ModuloEditor | null>(null);
  const [tituloModulo, setTituloModulo] = useState("");
  const [moduloDaAula, setModuloDaAula] = useState<ModuloEditor | null>(null);
  const [aulaEditando, setAulaEditando] = useState<AulaEditor | null>(null);
  const focoAulaAoVoltar = useRef<AulaEditor["id"] | null>(null);
  const [publicacoes, setPublicacoes] = useState<
    readonly {
      aulaId: AulaEditor["id"];
      rascunho: AulaEditor["rascunho"];
      versaoId: VersaoConteudoId;
    }[]
  >([]);
  const [tituloAula, setTituloAula] = useState("");
  const [duracaoAula, setDuracaoAula] = useState("");
  const [textoAula, setTextoAula] = useState("");
  const [tipoAula, setTipoAula] = useState<TipoAula>("texto");
  const [agenda, setAgenda] = useState<readonly EventoAoVivoResumo[]>([]);
  const [encontro, setEncontro] = useState<EventoAoVivoResumo | null>(null);
  const [erroAgenda, setErroAgenda] = useState<Error | null>(null);
  const [carregandoAgenda, setCarregandoAgenda] = useState(false);
  const emOperacao = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [mensagem, setMensagem] = useState("");
  const alterado =
    JSON.stringify({ ...dados, objetivos: objetivos.split("\n") }) !==
    JSON.stringify(salvos);
  const cursoPublicadoSemMudancas =
    curso.publicado !== null &&
    JSON.stringify(curso.publicado) === JSON.stringify(salvos);
  const moduloAlterado =
    moduloEditado !== null && tituloModulo !== moduloEditado.titulo;
  const aulaNovaAlterada =
    moduloDaAula !== null &&
    (tituloAula !== "" ||
      duracaoAula !== "" ||
      textoAula !== "" ||
      tipoAula !== "texto");
  const formulariosAlterados =
    alterado || moduloAlterado || aulaNovaAlterada || nomeModulo !== "";
  useBlocker({
    shouldBlockFn: () =>
      ocupado ||
      (formulariosAlterados &&
        !window.confirm("Descartar as alterações não salvas?")),
    enableBeforeUnload: ocupado || formulariosAlterados,
  });

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const entrada = { ...dados, objetivos: objetivos.split("\n") };
        const atualizado = await comPrazo(
          120_000,
          "O navegador não recebeu resposta do salvamento do curso no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.editarCurso(
              { cursoId: curso.id, dados: entrada },
              { signal },
            ),
        );
        setDados(atualizado.rascunho);
        setCurso(atualizado);
        setObjetivos(atualizado.rascunho.objetivos.join("\n"));
        setSalvos(atualizado.rascunho);
        setMensagem("Rascunho salvo.");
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

  async function publicar() {
    if (emOperacao.current || alterado || cursoPublicadoSemMudancas) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const publicado = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da publicação do curso no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.publicarCurso(
              { cursoId: curso.id },
              { signal },
            ),
        );
        setCurso(publicado);
        setMensagem("Curso publicado.");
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

  async function criarModulo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const criado = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da criação do módulo no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.criarModulo(
              { cursoId: curso.id, dados: { titulo: nomeModulo } },
              { signal },
            ),
        );
        setModulos((atuais) => [...atuais, criado]);
        setAulas((atuais) => [...atuais, { moduloId: criado.id, itens: [] }]);
        setNomeModulo("");
        setMensagem(`Módulo ${criado.titulo} criado.`);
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

  async function salvarModulo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current || moduloEditado === null) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const atualizado = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da edição do módulo no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.editarModulo(
              {
                moduloId: moduloEditado.id,
                dados: { titulo: tituloModulo },
              },
              { signal },
            ),
        );
        setModulos((atuais) =>
          atuais.map((item) => (item.id === atualizado.id ? atualizado : item)),
        );
        setModuloEditado(null);
        setMensagem("Módulo atualizado.");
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

  async function excluirModulo(modulo: ModuloEditor) {
    if (
      emOperacao.current ||
      !window.confirm(`Excluir o módulo ${modulo.titulo}?`)
    )
      return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        await comPrazo(
          120_000,
          "O navegador não recebeu resposta da exclusão do módulo no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.excluirModulo(
              { moduloId: modulo.id },
              { signal },
            ),
        );
        setModulos((atuais) => atuais.filter((item) => item.id !== modulo.id));
        setAulas((atuais) =>
          atuais.filter((item) => item.moduloId !== modulo.id),
        );
        setMensagem("Módulo excluído.");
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

  async function carregarAgenda() {
    setCarregandoAgenda(true);
    setErroAgenda(null);
    await executarNaTela(
      async () => {
        const eventos = await comPrazo(
          120_000,
          "Prazo da agenda excedido",
          (signal) => cliente.eventosAoVivo.agenda({}, { signal }),
        );
        setAgenda(eventos);
      },
      (falha) => {
        setErroAgenda(falha);
      },
      () => {
        setCarregandoAgenda(false);
      },
    );
  }

  async function criarAula(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emOperacao.current || moduloDaAula === null) return;
    if (tipoAula === "ao_vivo" && encontro === null) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        const dados = dadosAulaSchema.parse({
          tipo: tipoAula,
          titulo: tituloAula,
          duracaoMinutos: Number(duracaoAula),
          blocos: [
            {
              id: blocoIdSchema.parse(crypto.randomUUID()),
              tipo: "texto",
              conteudo: [
                {
                  tipo: "paragrafo",
                  trechos: [
                    { texto: textoAula, negrito: false, italico: false },
                  ],
                },
              ],
            },
          ],
          ...(tipoAula === "ao_vivo" ? { encontro } : {}),
        });
        const criada = await comPrazo(
          120_000,
          "O navegador não recebeu resposta da criação da aula no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.criarAula(
              { moduloId: moduloDaAula.id, dados },
              { signal },
            ),
        );
        setAulas((atuais) =>
          atuais.map((item) =>
            item.moduloId === criada.moduloId
              ? { ...item, itens: [...item.itens, criada] }
              : item,
          ),
        );
        setModuloDaAula(null);
        setTituloAula("");
        setDuracaoAula("");
        setTextoAula("");
        setEncontro(null);
        setTipoAula("texto");
        setMensagem("Aula criada em rascunho.");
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

  async function excluirAula(aula: AulaEditor) {
    if (
      emOperacao.current ||
      !window.confirm(`Excluir a aula ${aula.rascunho.titulo}?`)
    )
      return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        await comPrazo(
          120_000,
          "O navegador não recebeu resposta da exclusão da aula no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.excluirAula({ aulaId: aula.id }, { signal }),
        );
        setAulas((atuais) =>
          atuais.map((item) =>
            item.moduloId === aula.moduloId
              ? {
                  ...item,
                  itens: item.itens.filter((atual) => atual.id !== aula.id),
                }
              : item,
          ),
        );
        setMensagem("Aula excluída.");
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
    setMensagem("");
    await executarNaTela(
      async () => {
        await comPrazo(
          120_000,
          "O navegador não recebeu resposta da reordenação dos módulos no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.reordenarModulos(
              { cursoId: curso.id, ids: ordenados.map((item) => item.id) },
              { signal },
            ),
        );
        setModulos(
          ordenados.map((item, indice) => ({ ...item, posicao: indice + 1 })),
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

  /** `aulasDoModulo` é a lista que a tela mostra, já na ordem. */
  async function moverAula(
    modulo: ModuloEditor,
    aulasDoModulo: readonly AulaEditor[],
    aula: AulaEditor,
    direcao: -1 | 1,
  ) {
    if (emOperacao.current) return;
    const ordenadas = [...aulasDoModulo];
    const origem = ordenadas.findIndex((item) => item.id === aula.id);
    const destino = origem + direcao;
    const vizinha = ordenadas[destino];
    if (vizinha === undefined) return;
    ordenadas[origem] = vizinha;
    ordenadas[destino] = aula;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    setMensagem("");
    await executarNaTela(
      async () => {
        await comPrazo(
          120_000,
          "O navegador não recebeu resposta da reordenação das aulas no prazo; o resultado remoto permanece desconhecido.",
          (signal) =>
            cliente.conteudoGestao.reordenarAulas(
              { moduloId: modulo.id, ids: ordenadas.map((item) => item.id) },
              { signal },
            ),
        );
        setAulas((atuais) =>
          atuais.map((item) =>
            item.moduloId === modulo.id
              ? {
                  ...item,
                  itens: ordenadas.map((atual, indice) => ({
                    ...atual,
                    posicao: indice + 1,
                  })),
                }
              : item,
          ),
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

  async function abrirAula(modulo: ModuloEditor, aula: AulaEditor) {
    if (emOperacao.current) return;
    emOperacao.current = true;
    setOcupado(true);
    setErro(null);
    await executarNaTela(
      async () => {
        const atuais = await comPrazo(
          120_000,
          "Prazo de leitura da aula excedido",
          (signal) =>
            cliente.conteudoGestao.listarAulas(
              { moduloId: modulo.id },
              { signal },
            ),
        );
        // A aula pode ter sido excluída desde a última leitura.
        const atual = atuais.find((item) => item.id === aula.id);
        if (atual === undefined) {
          setErro(new Error("Aula não encontrada."));
          return;
        }
        setAulas((grupos) =>
          grupos.map((grupo) =>
            grupo.moduloId === modulo.id ? { ...grupo, itens: atuais } : grupo,
          ),
        );
        setAulaEditando(atual);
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

  if (aulaEditando !== null) {
    const aulaAtual = aulaEditando;
    const ultimaPublicacao = publicacoes.findLast(
      (item) =>
        item.aulaId === aulaAtual.id &&
        item.versaoId === aulaAtual.versaoPublicadaId,
    );
    return (
      <EditorAula
        key={aulaAtual.id}
        aula={aulaAtual}
        cliente={cliente}
        enviarUpload={enviarUpload}
        versaoPublicadaId={aulaAtual.versaoPublicadaId}
        aoFechar={() => {
          focoAulaAoVoltar.current = aulaAtual.id;
          setAulaEditando(null);
        }}
        aoSalvar={(atualizada) => {
          setAulaEditando(atualizada);
          setAulas((atuais) =>
            atuais.map((grupo) => ({
              ...grupo,
              itens: grupo.itens.map((item) =>
                item.id === atualizada.id ? atualizada : item,
              ),
            })),
          );
        }}
        publicacaoConfirmada={
          ultimaPublicacao !== undefined
            ? JSON.stringify(ultimaPublicacao.rascunho) ===
              JSON.stringify(aulaAtual.rascunho)
            : aulaAtual.publicada !== null &&
              JSON.stringify(aulaAtual.publicada) ===
                JSON.stringify(aulaAtual.rascunho)
        }
        aoPublicar={(versaoId) => {
          setAulaEditando({ ...aulaAtual, versaoPublicadaId: versaoId });
          setPublicacoes((atuais) => [
            ...atuais,
            { aulaId: aulaAtual.id, rascunho: aulaAtual.rascunho, versaoId },
          ]);
        }}
      />
    );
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
                disabled={alterado || cursoPublicadoSemMudancas}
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
                  aria-label={`Subir módulo ${indice + 1}: ${modulo.titulo}`}
                  disabled={ocupado || indice === 0}
                  onClick={() => void mover(modulo, -1)}
                >
                  Subir
                </Button>
                <Button
                  variant="outline"
                  aria-label={`Descer módulo ${indice + 1}: ${modulo.titulo}`}
                  disabled={ocupado || indice === modulos.length - 1}
                  onClick={() => void mover(modulo, 1)}
                >
                  Descer
                </Button>
                <Button
                  variant="outline"
                  aria-label={`Renomear módulo ${indice + 1}: ${modulo.titulo}`}
                  disabled={ocupado}
                  onClick={() => {
                    if (
                      moduloAlterado &&
                      !window.confirm("Descartar o nome em edição?")
                    )
                      return;
                    setModuloEditado(modulo);
                    setTituloModulo(modulo.titulo);
                  }}
                >
                  Renomear
                </Button>
                <Button
                  variant="outline"
                  aria-label={`Excluir módulo ${indice + 1}: ${modulo.titulo}`}
                  disabled={ocupado}
                  onClick={() => void excluirModulo(modulo)}
                >
                  Excluir módulo
                </Button>
              </div>
              {moduloEditado !== null && moduloEditado.id === modulo.id ? (
                <form
                  onSubmit={(e) => void salvarModulo(e)}
                  className="flex flex-col gap-3"
                >
                  <Label htmlFor={`modulo-${modulo.id}`}>Nome do módulo</Label>
                  <Input
                    id={`modulo-${modulo.id}`}
                    required
                    disabled={ocupado}
                    value={tituloModulo}
                    onChange={(e) => setTituloModulo(e.target.value)}
                  />
                  <div className="flex gap-3">
                    <Button type="submit" disabled={ocupado}>
                      Salvar nome
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={ocupado}
                      onClick={() => {
                        if (
                          !moduloAlterado ||
                          window.confirm("Descartar o nome em edição?")
                        )
                          setModuloEditado(null);
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </form>
              ) : null}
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
                          {publicacoes
                            .filter((item) => item.aulaId === aula.id)
                            .map((item) => (
                              <span key={item.versaoId}>
                                Publicação confirmada: {item.versaoId}
                              </span>
                            ))}
                          <Button
                            variant="outline"
                            aria-label={`Editar aula ${indiceAula + 1}: ${aula.rascunho.titulo}, módulo ${indice + 1}: ${modulo.titulo}`}
                            disabled={ocupado}
                            ref={(elemento) => {
                              if (
                                elemento !== null &&
                                focoAulaAoVoltar.current === aula.id
                              ) {
                                elemento.focus();
                                focoAulaAoVoltar.current = null;
                              }
                            }}
                            onClick={() => void abrirAula(modulo, aula)}
                          >
                            Editar aula
                          </Button>
                          <Button
                            variant="outline"
                            aria-label={`Subir aula ${indiceAula + 1}: ${aula.rascunho.titulo}, módulo ${indice + 1}: ${modulo.titulo}`}
                            disabled={ocupado || indiceAula === 0}
                            onClick={() =>
                              void moverAula(modulo, ordenadas, aula, -1)
                            }
                          >
                            Subir aula
                          </Button>
                          <Button
                            variant="outline"
                            aria-label={`Descer aula ${indiceAula + 1}: ${aula.rascunho.titulo}, módulo ${indice + 1}: ${modulo.titulo}`}
                            disabled={
                              ocupado || indiceAula === ordenadas.length - 1
                            }
                            onClick={() =>
                              void moverAula(modulo, ordenadas, aula, 1)
                            }
                          >
                            Descer aula
                          </Button>
                          <Button
                            variant="outline"
                            aria-label={`Excluir aula ${indiceAula + 1}: ${aula.rascunho.titulo}, módulo ${indice + 1}: ${modulo.titulo}`}
                            disabled={ocupado}
                            onClick={() => void excluirAula(aula)}
                          >
                            Excluir aula
                          </Button>
                        </li>
                      )),
                  )}
              </ul>
              <Button
                variant="outline"
                disabled={ocupado}
                onClick={() => {
                  if (
                    aulaNovaAlterada &&
                    !window.confirm("Descartar a aula em edição?")
                  )
                    return;
                  setModuloDaAula(modulo);
                  setTituloAula("");
                  setDuracaoAula("");
                  setTextoAula("");
                  setEncontro(null);
                  setErroAgenda(null);
                  setTipoAula("texto");
                }}
              >
                Criar aula
              </Button>
              {moduloDaAula !== null && moduloDaAula.id === modulo.id ? (
                <form
                  onSubmit={(e) => void criarAula(e)}
                  className="flex flex-col gap-3"
                >
                  <fieldset disabled={ocupado} className="flex flex-col gap-3">
                    <Label htmlFor={`aula-titulo-${modulo.id}`}>
                      Título da aula
                    </Label>
                    <Input
                      id={`aula-titulo-${modulo.id}`}
                      required
                      value={tituloAula}
                      onChange={(e) => setTituloAula(e.target.value)}
                    />
                    <Label htmlFor={`aula-duracao-${modulo.id}`}>
                      Duração em minutos
                    </Label>
                    <Input
                      id={`aula-duracao-${modulo.id}`}
                      type="number"
                      min="1"
                      required
                      value={duracaoAula}
                      onChange={(e) => setDuracaoAula(e.target.value)}
                    />
                    <Label htmlFor={`aula-tipo-${modulo.id}`}>Tipo</Label>
                    <select
                      id={`aula-tipo-${modulo.id}`}
                      value={tipoAula}
                      onChange={(e) => {
                        const tipo = tipoAulaSchema.parse(e.target.value);
                        setTipoAula(tipo);
                        setEncontro(null);
                        if (tipo === "ao_vivo") void carregarAgenda();
                      }}
                    >
                      <option value="texto">Texto</option>
                      <option value="video">Vídeo</option>
                      <option value="ao_vivo">Ao vivo</option>
                    </select>
                    {tipoAula === "ao_vivo" ? (
                      <>
                        <Label htmlFor={`aula-encontro-${modulo.id}`}>
                          Encontro
                        </Label>
                        {carregandoAgenda ? (
                          <p role="status">Carregando agenda.</p>
                        ) : null}
                        {erroAgenda === null ? null : (
                          <p role="alert">{erroAgenda.message}</p>
                        )}
                        <select
                          id={`aula-encontro-${modulo.id}`}
                          required
                          disabled={carregandoAgenda}
                          value={encontro === null ? "" : encontro.id}
                          onChange={(e) => {
                            const escolhido = agenda.find(
                              (item) => item.id === e.target.value,
                            );
                            if (escolhido !== undefined) setEncontro(escolhido);
                          }}
                        >
                          <option value="">Escolha o encontro</option>
                          {agenda.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.titulo}
                            </option>
                          ))}
                        </select>
                        {erroAgenda === null ? null : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => void carregarAgenda()}
                          >
                            Carregar agenda
                          </Button>
                        )}
                      </>
                    ) : null}
                    <Label htmlFor={`aula-texto-${modulo.id}`}>
                      Texto inicial
                    </Label>
                    <Textarea
                      id={`aula-texto-${modulo.id}`}
                      required
                      value={textoAula}
                      onChange={(e) => setTextoAula(e.target.value)}
                    />
                    <div className="flex gap-3">
                      <Button type="submit" disabled={carregandoAgenda}>
                        Criar rascunho
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          if (
                            !aulaNovaAlterada ||
                            window.confirm("Descartar a aula em edição?")
                          ) {
                            setModuloDaAula(null);
                            setTituloAula("");
                            setDuracaoAula("");
                            setTextoAula("");
                            setTipoAula("texto");
                            setEncontro(null);
                          }
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </fieldset>
                </form>
              ) : null}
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
