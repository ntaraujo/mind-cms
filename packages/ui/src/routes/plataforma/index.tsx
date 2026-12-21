import { useMemo, useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Clock, Pencil, Plus, Search } from "lucide-react";

import type { CursoEditor, Jornada, Pilar } from "@mind/contrato";

import { CabecalhoPainel } from "@/componentes/cabecalho-painel";
import { EstadoVazio } from "@/componentes/estados";
import { corDoPilar } from "@/componentes/pilar";
import { Campo, linhas } from "@/componentes/plataforma/campo";
import { AvisoFalha, FalhaDaTela } from "@/componentes/plataforma/estados";
import { SeloSituacao } from "@/componentes/plataforma/selo-situacao";
import { Button } from "@/componentes/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialog";
import { Input } from "@/componentes/ui/input";
import { Textarea } from "@/componentes/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/componentes/ui/toggle-group";
import { executar, motivoDaFalha } from "@/lib/chamada";
import { formatarDuracao, plural } from "@/lib/formato";
import {
  situacaoConteudo,
  type SituacaoConteudo,
} from "@/lib/situacao-conteudo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/")({
  loader: async ({ context: { cliente } }) => {
    const [cursos, jornadas] = await Promise.all([
      executar((signal) =>
        cliente.conteudoGestao.listarCursos(undefined, { signal }),
      ),
      executar((signal) =>
        cliente.conteudoGestao.listarJornadas(undefined, { signal }),
      ),
    ]);
    if (!cursos.ok) return cursos;
    if (!jornadas.ok) return jornadas;
    return {
      ok: true as const,
      valor: { cursos: cursos.valor, jornadas: jornadas.valor },
    };
  },
  head: () => ({ meta: [{ title: "Cursos e jornadas · Plataforma" }] }),
  component: TelaCursos,
});

type FiltroSituacao = "todos" | SituacaoConteudo;

const filtrosSituacao: readonly {
  readonly valor: FiltroSituacao;
  readonly rotulo: string;
}[] = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "publicado", rotulo: "Publicados" },
  { valor: "alterado", rotulo: "Com mudanças" },
  { valor: "rascunho", rotulo: "Rascunhos" },
];

const ordemPilar: Readonly<Record<Pilar, number>> = {
  flow: 0,
  focus: 1,
  mastery: 2,
};

function TelaCursos() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return <FalhaDaTela titulo="os cursos e jornadas" falha={leitura} />;
  return (
    <Cursos
      cursosIniciais={leitura.valor.cursos}
      jornadasIniciais={leitura.valor.jornadas}
    />
  );
}

function Cursos({
  cursosIniciais,
  jornadasIniciais,
}: {
  cursosIniciais: readonly CursoEditor[];
  jornadasIniciais: readonly Jornada[];
}) {
  const [jornadas, setJornadas] = useState(jornadasIniciais);
  const [busca, setBusca] = useState("");
  const [jornadaFiltro, setJornadaFiltro] = useState<string>("todas");
  const [situacaoFiltro, setSituacaoFiltro] = useState<FiltroSituacao>("todos");
  const [criando, setCriando] = useState(false);
  const [editandoJornada, setEditandoJornada] = useState<Jornada | null>(null);

  const ordenadas = useMemo(
    () =>
      [...jornadas].sort((a, b) => ordemPilar[a.pilar] - ordemPilar[b.pilar]),
    [jornadas],
  );

  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = cursosIniciais.filter((curso) => {
    const situacao = situacaoConteudo(curso.rascunho, curso.publicado);
    if (situacaoFiltro !== "todos" && situacao !== situacaoFiltro) return false;
    if (termo === "") return true;
    return `${curso.rascunho.titulo} ${curso.rascunho.subtitulo}`
      .toLocaleLowerCase("pt-BR")
      .includes(termo);
  });
  const contagem = (situacao: SituacaoConteudo) =>
    cursosIniciais.filter(
      (curso) => situacaoConteudo(curso.rascunho, curso.publicado) === situacao,
    ).length;
  const filtrando = termo !== "" || situacaoFiltro !== "todos";
  const jornadasNaTela = ordenadas.filter(
    (jornada) => jornadaFiltro === "todas" || jornada.id === jornadaFiltro,
  );
  const nenhumResultado =
    filtrando &&
    jornadasNaTela.every(
      (jornada) =>
        !visiveis.some((curso) => curso.rascunho.jornadaId === jornada.id),
    );

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPainel
        titulo="Cursos e jornadas"
        descricao="O que os alunos veem no catálogo. Rascunhos e mudanças ficam só aqui até você publicar."
        acoes={
          <Button onClick={() => setCriando(true)}>
            <Plus aria-hidden />
            <span className="hidden sm:inline">Novo curso</span>
            <span className="sm:hidden">Novo</span>
          </Button>
        }
      />

      <section aria-label="Resumo" className="grid gap-3 sm:grid-cols-3">
        <Numero
          valor={cursosIniciais.length}
          rotulo={cursosIniciais.length === 1 ? "curso" : "cursos"}
        />
        <Numero
          valor={contagem("publicado")}
          rotulo="publicados sem pendência"
        />
        <Numero
          valor={contagem("alterado") + contagem("rascunho")}
          rotulo="com algo para publicar"
          destaque={contagem("alterado") + contagem("rascunho") > 0}
        />
      </section>

      <section
        aria-labelledby="titulo-jornadas"
        className="flex flex-col gap-3"
      >
        <h2 id="titulo-jornadas" className="sr-only">
          Jornadas
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {ordenadas.map((jornada) => {
            const total = cursosIniciais.filter(
              (curso) => curso.rascunho.jornadaId === jornada.id,
            ).length;
            const selecionada = jornadaFiltro === jornada.id;
            return (
              <li key={jornada.id}>
                <article
                  className={cn(
                    "relative flex h-full flex-col gap-3 overflow-hidden rounded-cartao bg-card p-5 pl-7 transition-shadow",
                    selecionada && "ring-2 ring-dark",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-y-0 left-0 w-2",
                      corDoPilar[jornada.pilar].preenchimento,
                    )}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col">
                      <h3 className="text-titulo-3">{jornada.nome}</h3>
                      <p className="text-sm font-bold text-muted-foreground">
                        {jornada.tema}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar a jornada ${jornada.nome}`}
                      onClick={() => setEditandoJornada(jornada)}
                    >
                      <Pencil aria-hidden />
                    </Button>
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {jornada.descricao}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">
                      {plural(total, "curso", "cursos")}
                    </span>
                    <Button
                      variant={selecionada ? "default" : "outline"}
                      size="sm"
                      aria-pressed={selecionada}
                      onClick={() =>
                        setJornadaFiltro(selecionada ? "todas" : jornada.id)
                      }
                    >
                      {selecionada ? "Ver todas" : "Só esta"}
                    </Button>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Buscar curso pelo título"
            placeholder="Buscar curso"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            className="pl-11"
          />
        </div>
        <ToggleGroup
          type="single"
          aria-label="Filtrar pela situação"
          value={situacaoFiltro}
          onValueChange={(valor) => {
            const escolhido = filtrosSituacao.find(
              (filtro) => filtro.valor === valor,
            );
            if (escolhido !== undefined) setSituacaoFiltro(escolhido.valor);
          }}
          variant="outline"
          size="sm"
          spacing={2}
          className="flex-wrap justify-start"
        >
          {filtrosSituacao.map((filtro) => (
            <ToggleGroupItem key={filtro.valor} value={filtro.valor}>
              {filtro.rotulo}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {nenhumResultado ? (
        <EstadoVazio
          titulo="Nenhum curso com esses filtros"
          nivel="h2"
          acao={
            <Button
              variant="outline"
              onClick={() => {
                setBusca("");
                setSituacaoFiltro("todos");
              }}
            >
              Limpar filtros
            </Button>
          }
        >
          Tente outra palavra ou mostre todas as situações.
        </EstadoVazio>
      ) : (
        jornadasNaTela.map((jornada) => {
          const cursos = visiveis.filter(
            (curso) => curso.rascunho.jornadaId === jornada.id,
          );
          if (filtrando && cursos.length === 0) return null;
          return (
            <section
              key={jornada.id}
              aria-labelledby={`jornada-${jornada.id}`}
              className="flex flex-col gap-3"
            >
              <h2
                id={`jornada-${jornada.id}`}
                className="flex items-center gap-3 text-titulo-3"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-3 rounded-redondo",
                    corDoPilar[jornada.pilar].preenchimento,
                  )}
                />
                {jornada.nome}
                <span className="text-base font-bold tracking-normal text-muted-foreground">
                  {cursos.length}
                </span>
              </h2>
              {cursos.length === 0 ? (
                <EstadoVazio
                  titulo={`${jornada.nome} ainda não tem cursos`}
                  acao={
                    <Button variant="outline" onClick={() => setCriando(true)}>
                      <Plus aria-hidden />
                      Criar o primeiro
                    </Button>
                  }
                >
                  Um curso novo começa como rascunho e só aparece para os alunos
                  quando você publicar.
                </EstadoVazio>
              ) : (
                <ul className="flex flex-col gap-2">
                  {cursos.map((curso) => (
                    <li key={curso.id}>
                      <LinhaCurso curso={curso} pilar={jornada.pilar} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}

      <NovoCurso
        aberto={criando}
        aoFechar={() => setCriando(false)}
        jornadas={ordenadas}
        jornadaInicial={jornadaFiltro === "todas" ? null : jornadaFiltro}
      />
      {editandoJornada === null ? null : (
        <EditarJornada
          jornada={editandoJornada}
          aoFechar={() => setEditandoJornada(null)}
          aoSalvar={(salva) => {
            setJornadas((atuais) =>
              atuais.map((item) => (item.id === salva.id ? salva : item)),
            );
            setEditandoJornada(null);
          }}
        />
      )}
    </div>
  );
}

function Numero({
  valor,
  rotulo,
  destaque = false,
}: {
  valor: number;
  rotulo: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline gap-3 rounded-cartao bg-card px-6 py-5",
        destaque && "bg-amarelo",
      )}
    >
      <span className="text-numero font-black">{valor}</span>
      <span className="font-bold text-muted-foreground">{rotulo}</span>
    </div>
  );
}

function LinhaCurso({ curso, pilar }: { curso: CursoEditor; pilar: Pilar }) {
  const situacao = situacaoConteudo(curso.rascunho, curso.publicado);
  return (
    <Link
      to="/plataforma/cursos/$cursoId"
      params={{ cursoId: curso.id }}
      className="group relative flex flex-col gap-3 overflow-hidden rounded-cartao bg-card p-5 pl-7 transition-colors hover:bg-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex-row md:items-center md:gap-6"
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-1.5",
          corDoPilar[pilar].preenchimento,
        )}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-lg font-black tracking-[-0.02em]">
          {curso.rascunho.titulo}
        </span>
        <span className="line-clamp-1 text-sm text-muted-foreground">
          {curso.rascunho.subtitulo}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-3 md:shrink-0">
        <span className="flex items-center gap-1.5 text-sm font-bold text-muted-foreground">
          <Clock aria-hidden className="size-4" />
          {formatarDuracao(curso.rascunho.duracaoMinutos)}
        </span>
        <SeloSituacao situacao={situacao} curto />
        <ArrowRight
          aria-hidden
          className="hidden size-5 text-muted-foreground transition-transform group-hover:translate-x-1 md:block"
        />
      </span>
    </Link>
  );
}

function NovoCurso({
  aberto,
  aoFechar,
  jornadas,
  jornadaInicial,
}: {
  aberto: boolean;
  aoFechar: () => void;
  jornadas: readonly Jornada[];
  jornadaInicial: string | null;
}) {
  const { cliente } = Route.useRouteContext();
  const navegar = useNavigate();
  const [jornadaId, setJornadaId] = useState<string | null>(jornadaInicial);
  const [titulo, setTitulo] = useState("");
  const [subtitulo, setSubtitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [objetivos, setObjetivos] = useState("");
  const [duracao, setDuracao] = useState("60");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const jornada = jornadas.find((item) => item.id === jornadaId);

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    if (jornada === undefined) {
      setErro("Escolha a jornada do curso.");
      return;
    }
    const listaObjetivos = linhas(objetivos);
    if (listaObjetivos.length === 0) {
      setErro("Escreva ao menos um objetivo, um por linha.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.criarCurso(
        {
          jornadaId: jornada.id,
          titulo: titulo.trim(),
          subtitulo: subtitulo.trim(),
          descricao: descricao.trim(),
          objetivos: listaObjetivos,
          duracaoMinutos: Number(duracao),
        },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar o curso", resultado));
      return;
    }
    await navegar({
      to: "/plataforma/cursos/$cursoId",
      params: { cursoId: resultado.valor.id },
    });
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) aoFechar();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto md:max-w-xl">
        <DialogHeader>
          <DialogTitle>Novo curso</DialogTitle>
          <DialogDescription>
            Ele nasce como rascunho. Depois você monta os módulos e as aulas.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(evento) => void criar(evento)}
        >
          <fieldset className="flex flex-col gap-2" disabled={enviando}>
            <legend className="mb-2 text-sm font-bold">Jornada</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {jornadas.map((item) => (
                <label
                  key={item.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-quadro border border-border bg-card px-4 py-3 font-bold has-[:checked]:border-dark has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                    corDoPilar[item.pilar].tom8,
                  )}
                >
                  <input
                    type="radio"
                    name="jornada"
                    value={item.id}
                    checked={jornadaId === item.id}
                    onChange={() => setJornadaId(item.id)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={cn(
                      "size-3 shrink-0 rounded-redondo",
                      corDoPilar[item.pilar].preenchimento,
                    )}
                  />
                  <span className="flex flex-col leading-tight">
                    {item.nome}
                    <span className="text-xs text-muted-foreground">
                      {item.tema}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-4" disabled={enviando}>
            <Campo id="novo-titulo" rotulo="Título">
              <Input
                id="novo-titulo"
                required
                value={titulo}
                onChange={(evento) => setTitulo(evento.target.value)}
              />
            </Campo>
            <Campo
              id="novo-subtitulo"
              rotulo="Subtítulo"
              dica="Uma frase que aparece abaixo do título no catálogo."
            >
              <Input
                id="novo-subtitulo"
                required
                aria-describedby="novo-subtitulo-dica"
                value={subtitulo}
                onChange={(evento) => setSubtitulo(evento.target.value)}
              />
            </Campo>
            <Campo id="novo-descricao" rotulo="Descrição">
              <Textarea
                id="novo-descricao"
                required
                rows={3}
                value={descricao}
                onChange={(evento) => setDescricao(evento.target.value)}
              />
            </Campo>
            <Campo
              id="novo-objetivos"
              rotulo="Objetivos"
              dica="Um por linha. O aluno lê como “Ao final você vai…”."
            >
              <Textarea
                id="novo-objetivos"
                required
                rows={3}
                aria-describedby="novo-objetivos-dica"
                value={objetivos}
                onChange={(evento) => setObjetivos(evento.target.value)}
              />
            </Campo>
            <Campo id="novo-duracao" rotulo="Duração estimada, em minutos">
              <Input
                id="novo-duracao"
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={duracao}
                onChange={(evento) => setDuracao(evento.target.value)}
                className="max-w-40"
              />
            </Campo>
          </fieldset>
          {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={enviando}
              onClick={aoFechar}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? "Criando" : "Criar e abrir"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditarJornada({
  jornada,
  aoFechar,
  aoSalvar,
}: {
  jornada: Jornada;
  aoFechar: () => void;
  aoSalvar: (jornada: Jornada) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [nome, setNome] = useState(jornada.nome);
  const [tema, setTema] = useState(jornada.tema);
  const [descricao, setDescricao] = useState(jornada.descricao);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.editarJornada(
        {
          jornadaId: jornada.id,
          dados: {
            pilar: jornada.pilar,
            nome: nome.trim(),
            tema: tema.trim(),
            descricao: descricao.trim(),
          },
        },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("salvar a jornada", resultado));
      return;
    }
    aoSalvar(resultado.valor);
  }

  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) aoFechar();
      }}
    >
      <DialogContent className="md:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <span
              aria-hidden
              className={cn(
                "size-3 rounded-redondo",
                corDoPilar[jornada.pilar].preenchimento,
              )}
            />
            Jornada {jornada.nome}
          </DialogTitle>
          <DialogDescription>
            A cor acompanha o pilar e não muda. Nome, tema e descrição aparecem
            no catálogo do aluno.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(evento) => void salvar(evento)}
        >
          <fieldset className="flex flex-col gap-4" disabled={enviando}>
            <Campo id="jornada-nome" rotulo="Nome">
              <Input
                id="jornada-nome"
                required
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
              />
            </Campo>
            <Campo id="jornada-tema" rotulo="Tema">
              <Input
                id="jornada-tema"
                required
                value={tema}
                onChange={(evento) => setTema(evento.target.value)}
              />
            </Campo>
            <Campo id="jornada-descricao" rotulo="Descrição">
              <Textarea
                id="jornada-descricao"
                required
                rows={4}
                value={descricao}
                onChange={(evento) => setDescricao(evento.target.value)}
              />
            </Campo>
          </fieldset>
          {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={enviando}
              onClick={aoFechar}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? "Salvando" : "Salvar jornada"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
