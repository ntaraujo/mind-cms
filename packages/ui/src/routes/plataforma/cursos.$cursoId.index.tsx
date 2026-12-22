import { useState, type DragEvent, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Clock,
  EllipsisVertical,
  FileText,
  GripVertical,
  Pencil,
  Plus,
  Radio,
  Trash2,
  Upload,
  Video,
  type LucideIcon,
} from "lucide-react";

import {
  blocoIdSchema,
  cursoIdSchema,
  type AulaEditor,
  type ClienteContrato,
  type CursoEditor,
  type DadosAula,
  type DadosCurso,
  type EventoAoVivoResumo,
  type Jornada,
  type ModuloEditor,
  type TipoAula,
} from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { Campo, linhas } from "@/componentes/plataforma/campo";
import { Confirmar } from "@/componentes/plataforma/confirmar";
import {
  AvisoFalha,
  FalhaDaTela,
  RotuloSecao,
} from "@/componentes/plataforma/estados";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/componentes/ui/dropdown-menu";
import { Input } from "@/componentes/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/select";
import { Textarea } from "@/componentes/ui/textarea";
import { lerTodasAsJornadas, lerTodosOsCursos } from "@/lib/conteudo-paginado";
import { executar, motivoDaFalha, type Resultado } from "@/lib/chamada";
import { formatarDiaEHora, formatarDuracao, plural } from "@/lib/formato";
import { situacaoConteudo } from "@/lib/situacao-conteudo";
import { cn } from "@/lib/utils";

type ModuloComAulas = {
  readonly modulo: ModuloEditor;
  readonly aulas: readonly AulaEditor[];
};

const lerCurso = async (
  cliente: ClienteContrato,
  cursoId: CursoEditor["id"],
): Promise<
  Resultado<{
    curso: CursoEditor;
    jornadas: readonly Jornada[];
    modulos: readonly ModuloComAulas[];
  }>
> => {
  const [cursos, jornadas, modulos] = await Promise.all([
    lerTodosOsCursos(cliente),
    lerTodasAsJornadas(cliente),
    executar((signal) =>
      cliente.conteudoGestao.listarModulos({ cursoId }, { signal }),
    ),
  ]);
  if (!cursos.ok) return cursos;
  if (!jornadas.ok) return jornadas;
  if (!modulos.ok) return modulos;
  const curso = cursos.valor.find((item) => item.id === cursoId);
  if (curso === undefined)
    return {
      ok: false,
      codigo: "NAO_ENCONTRADO",
      mensagem: "O curso não está na lista.",
    };
  const ordenados = [...modulos.valor].sort((a, b) => a.posicao - b.posicao);
  const aulas = await Promise.all(
    ordenados.map((modulo) =>
      executar((signal) =>
        cliente.conteudoGestao.listarAulas({ moduloId: modulo.id }, { signal }),
      ),
    ),
  );
  const comAulas: ModuloComAulas[] = [];
  for (const [indice, modulo] of ordenados.entries()) {
    const lidas = aulas[indice];
    if (lidas === undefined) continue;
    if (!lidas.ok) return lidas;
    comAulas.push({
      modulo,
      aulas: [...lidas.valor].sort((a, b) => a.posicao - b.posicao),
    });
  }
  return {
    ok: true,
    valor: { curso, jornadas: jornadas.valor, modulos: comAulas },
  };
};

export const Route = createFileRoute("/plataforma/cursos/$cursoId/")({
  // A tela copia os dados para editar; sem cache, quem volta vê o que mudou.
  gcTime: 0,
  loader: async ({ context: { cliente }, params }) => {
    const cursoId = cursoIdSchema.safeParse(params.cursoId);
    if (!cursoId.success)
      return {
        ok: false as const,
        codigo: "NAO_ENCONTRADO" as const,
        mensagem: "Endereço de curso inválido.",
      };
    return lerCurso(cliente, cursoId.data);
  },
  head: () => ({ meta: [{ title: "Editor de curso · Plataforma" }] }),
  component: TelaCurso,
});

function TelaCurso() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok) return <FalhaDaTela titulo="o curso" falha={leitura} />;
  return <EditorCurso {...leitura.valor} />;
}

const iconeDoTipo: Readonly<Record<TipoAula, LucideIcon>> = {
  texto: FileText,
  video: Video,
  ao_vivo: Radio,
};
const rotuloDoTipo: Readonly<Record<TipoAula, string>> = {
  texto: "Texto",
  video: "Vídeo",
  ao_vivo: "Ao vivo",
};

function EditorCurso({
  curso: cursoInicial,
  jornadas,
  modulos: modulosIniciais,
}: {
  curso: CursoEditor;
  jornadas: readonly Jornada[];
  modulos: readonly ModuloComAulas[];
}) {
  const { cliente } = Route.useRouteContext();
  const navegar = useNavigate();
  const [curso, setCurso] = useState(cursoInicial);
  const [modulos, setModulos] = useState(modulosIniciais);
  const [aviso, setAviso] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [novaAulaEm, setNovaAulaEm] = useState<ModuloEditor | null>(null);
  const [excluir, setExcluir] = useState<
    | { tipo: "curso" }
    | { tipo: "modulo"; modulo: ModuloEditor }
    | { tipo: "aula"; aula: AulaEditor }
    | null
  >(null);
  const [arrastando, setArrastando] = useState<AulaEditor | null>(null);

  const jornada = jornadas.find((item) => item.id === curso.rascunho.jornadaId);
  const situacao = situacaoConteudo(curso.rascunho, curso.publicado);
  const todasAulas = modulos.flatMap((item) => item.aulas);
  const aulasPendentes = todasAulas.filter(
    (aula) => situacaoConteudo(aula.rascunho, aula.publicada) !== "publicado",
  ).length;
  const minutos = todasAulas.reduce(
    (total, aula) => total + aula.rascunho.duracaoMinutos,
    0,
  );

  async function publicar() {
    if (publicando) return;
    setPublicando(true);
    setAviso(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.publicarCurso({ cursoId: curso.id }, { signal }),
    );
    setPublicando(false);
    if (!resultado.ok) {
      setAviso(motivoDaFalha("publicar o curso", resultado));
      return;
    }
    setCurso(resultado.valor);
  }

  async function reordenarModulos(ordem: readonly ModuloComAulas[]) {
    const anterior = modulos;
    setModulos(ordem);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.reordenarModulos(
        { cursoId: curso.id, ids: ordem.map((item) => item.modulo.id) },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setModulos(anterior);
      setAviso(motivoDaFalha("reordenar os módulos", resultado));
    }
  }

  async function reordenarAulas(
    moduloId: ModuloEditor["id"],
    ordem: readonly AulaEditor[],
  ) {
    const anterior = modulos;
    setModulos((atuais) =>
      atuais.map((item) =>
        item.modulo.id === moduloId ? { ...item, aulas: ordem } : item,
      ),
    );
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.reordenarAulas(
        { moduloId, ids: ordem.map((aula) => aula.id) },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setModulos(anterior);
      setAviso(motivoDaFalha("reordenar as aulas", resultado));
    }
  }

  function moverModulo(indice: number, direcao: -1 | 1) {
    const destino = indice + direcao;
    const atual = modulos[indice];
    const vizinho = modulos[destino];
    if (atual === undefined || vizinho === undefined) return;
    const ordem = [...modulos];
    ordem[indice] = vizinho;
    ordem[destino] = atual;
    void reordenarModulos(ordem);
  }

  function moverAula(item: ModuloComAulas, indice: number, direcao: -1 | 1) {
    const destino = indice + direcao;
    const atual = item.aulas[indice];
    const vizinha = item.aulas[destino];
    if (atual === undefined || vizinha === undefined) return;
    const ordem = [...item.aulas];
    ordem[indice] = vizinha;
    ordem[destino] = atual;
    void reordenarAulas(item.modulo.id, ordem);
  }

  function soltarAula(item: ModuloComAulas, alvo: AulaEditor) {
    if (arrastando === null || arrastando.moduloId !== item.modulo.id) return;
    if (arrastando.id === alvo.id) return;
    const sem = item.aulas.filter((aula) => aula.id !== arrastando.id);
    const posicao = sem.findIndex((aula) => aula.id === alvo.id);
    const origem = item.aulas.findIndex((aula) => aula.id === arrastando.id);
    const destinoIndice =
      origem < item.aulas.indexOf(alvo) ? posicao + 1 : posicao;
    const ordem = [
      ...sem.slice(0, destinoIndice),
      arrastando,
      ...sem.slice(destinoIndice),
    ];
    setArrastando(null);
    void reordenarAulas(item.modulo.id, ordem);
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <Link
          to="/plataforma"
          className="flex w-fit items-center gap-1 rounded-pilula py-2 pr-3 text-sm font-bold text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden className="size-4" />
          Cursos e jornadas
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {jornada === undefined ? null : (
                <span
                  className={cn(
                    "inline-flex h-7 items-center gap-2 rounded-pilula px-3 text-[0.8125rem] font-bold",
                    corDoPilar[jornada.pilar].tom16,
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 rounded-redondo",
                      corDoPilar[jornada.pilar].preenchimento,
                    )}
                  />
                  {jornada.nome} · {jornada.tema}
                </span>
              )}
              <SeloSituacao situacao={situacao} />
            </div>
            <h1 className="text-titulo-2 text-balance md:text-titulo-1">
              {curso.rascunho.titulo}
            </h1>
            <p className="leitura text-muted-foreground">
              {curso.rascunho.subtitulo}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              onClick={() => void publicar()}
              disabled={publicando || situacao === "publicado"}
            >
              <Upload aria-hidden />
              {publicando
                ? "Publicando"
                : situacao === "publicado"
                  ? "Publicado"
                  : situacao === "alterado"
                    ? "Publicar mudanças"
                    : "Publicar curso"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Mais ações do curso"
                >
                  <EllipsisVertical aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setExcluir({ tipo: "curso" })}
                >
                  <Trash2 aria-hidden />
                  Excluir curso
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-muted-foreground">
          <li>{plural(modulos.length, "módulo", "módulos")}</li>
          <li>{plural(todasAulas.length, "aula", "aulas")}</li>
          <li className="flex items-center gap-1.5">
            <Clock aria-hidden className="size-4" />
            {formatarDuracao(
              minutos > 0 ? minutos : curso.rascunho.duracaoMinutos,
            )}{" "}
            de aula
          </li>
          {aulasPendentes === 0 ? null : (
            <li className="text-coral-escuro">
              {plural(
                aulasPendentes,
                "aula com algo a publicar",
                "aulas com algo a publicar",
              )}
            </li>
          )}
        </ul>
        {aviso === null ? null : <AvisoFalha>{aviso}</AvisoFalha>}
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <section
          aria-labelledby="titulo-estrutura"
          className="flex flex-col gap-4"
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <RotuloSecao>Estrutura</RotuloSecao>
              <h2 id="titulo-estrutura" className="text-titulo-3">
                Módulos e aulas
              </h2>
            </div>
          </div>
          {modulos.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-cartao bg-card p-6">
              <p className="font-bold">Este curso ainda não tem módulos.</p>
              <p className="text-muted-foreground">
                Crie o primeiro módulo e depois as aulas dentro dele.
              </p>
            </div>
          ) : (
            <ol className="flex flex-col gap-4">
              {modulos.map((item, indice) => (
                <li key={item.modulo.id}>
                  <CartaoModulo
                    item={item}
                    numero={indice + 1}
                    primeiro={indice === 0}
                    ultimo={indice === modulos.length - 1}
                    cursoId={curso.id}
                    arrastando={arrastando}
                    aoArrastar={setArrastando}
                    aoSoltar={(alvo) => soltarAula(item, alvo)}
                    aoMoverModulo={(direcao) => moverModulo(indice, direcao)}
                    aoMoverAula={(indiceAula, direcao) =>
                      moverAula(item, indiceAula, direcao)
                    }
                    aoRenomear={(salvo) =>
                      setModulos((atuais) =>
                        atuais.map((atual) =>
                          atual.modulo.id === salvo.id
                            ? { ...atual, modulo: salvo }
                            : atual,
                        ),
                      )
                    }
                    aoExcluirModulo={() =>
                      setExcluir({ tipo: "modulo", modulo: item.modulo })
                    }
                    aoExcluirAula={(aula) => setExcluir({ tipo: "aula", aula })}
                    aoNovaAula={() => setNovaAulaEm(item.modulo)}
                  />
                </li>
              ))}
            </ol>
          )}
          <NovoModulo
            cursoId={curso.id}
            numero={modulos.length + 1}
            aoCriar={(modulo) =>
              setModulos((atuais) => [...atuais, { modulo, aulas: [] }])
            }
          />
        </section>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8">
          <DadosDoCurso curso={curso} jornadas={jornadas} aoSalvar={setCurso} />
        </aside>
      </div>

      {novaAulaEm === null ? null : (
        <NovaAula
          modulo={novaAulaEm}
          aoFechar={() => setNovaAulaEm(null)}
          aoCriar={(aula) => {
            void navegar({
              to: "/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId",
              params: {
                cursoId: curso.id,
                moduloId: aula.moduloId,
                aulaId: aula.id,
              },
            });
          }}
        />
      )}
      {excluir === null ? null : excluir.tipo === "curso" ? (
        <Confirmar
          titulo={`Excluir “${curso.rascunho.titulo}”?`}
          descricao="O curso, os módulos e as aulas saem do catálogo e do editor. Isso não se desfaz."
          rotuloAcao="Excluir curso"
          rotuloEnviando="Excluindo"
          aoFechar={() => setExcluir(null)}
          aoConfirmar={async () => {
            const resultado = await executar((signal) =>
              cliente.conteudoGestao.excluirCurso(
                { cursoId: curso.id },
                { signal },
              ),
            );
            if (!resultado.ok)
              return motivoDaFalha("excluir o curso", resultado);
            await navegar({ to: "/plataforma" });
            return null;
          }}
        />
      ) : excluir.tipo === "modulo" ? (
        <Confirmar
          titulo={`Excluir o módulo “${excluir.modulo.titulo}”?`}
          descricao="As aulas dentro dele também saem. Isso não se desfaz."
          rotuloAcao="Excluir módulo"
          rotuloEnviando="Excluindo"
          aoFechar={() => setExcluir(null)}
          aoConfirmar={async () => {
            const alvo = excluir.modulo;
            const resultado = await executar((signal) =>
              cliente.conteudoGestao.excluirModulo(
                { moduloId: alvo.id },
                { signal },
              ),
            );
            if (!resultado.ok)
              return motivoDaFalha("excluir o módulo", resultado);
            setModulos((atuais) =>
              atuais.filter((item) => item.modulo.id !== alvo.id),
            );
            return null;
          }}
        />
      ) : (
        <Confirmar
          titulo={`Excluir a aula “${excluir.aula.rascunho.titulo}”?`}
          descricao="O rascunho e a versão publicada saem. O progresso dos alunos nela deixa de contar. Isso não se desfaz."
          rotuloAcao="Excluir aula"
          rotuloEnviando="Excluindo"
          aoFechar={() => setExcluir(null)}
          aoConfirmar={async () => {
            const alvo = excluir.aula;
            const resultado = await executar((signal) =>
              cliente.conteudoGestao.excluirAula(
                { aulaId: alvo.id },
                { signal },
              ),
            );
            if (!resultado.ok)
              return motivoDaFalha("excluir a aula", resultado);
            setModulos((atuais) =>
              atuais.map((item) => ({
                ...item,
                aulas: item.aulas.filter((aula) => aula.id !== alvo.id),
              })),
            );
            return null;
          }}
        />
      )}
    </div>
  );
}

function CartaoModulo({
  item,
  numero,
  primeiro,
  ultimo,
  cursoId,
  arrastando,
  aoArrastar,
  aoSoltar,
  aoMoverModulo,
  aoMoverAula,
  aoRenomear,
  aoExcluirModulo,
  aoExcluirAula,
  aoNovaAula,
}: {
  item: ModuloComAulas;
  numero: number;
  primeiro: boolean;
  ultimo: boolean;
  cursoId: CursoEditor["id"];
  arrastando: AulaEditor | null;
  aoArrastar: (aula: AulaEditor | null) => void;
  aoSoltar: (alvo: AulaEditor) => void;
  aoMoverModulo: (direcao: -1 | 1) => void;
  aoMoverAula: (indice: number, direcao: -1 | 1) => void;
  aoRenomear: (modulo: ModuloEditor) => void;
  aoExcluirModulo: () => void;
  aoExcluirAula: (aula: AulaEditor) => void;
  aoNovaAula: () => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [renomeando, setRenomeando] = useState(false);
  const [titulo, setTitulo] = useState(item.modulo.titulo);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [alvoSoltura, setAlvoSoltura] = useState<AulaEditor["id"] | null>(null);
  const minutos = item.aulas.reduce(
    (total, aula) => total + aula.rascunho.duracaoMinutos,
    0,
  );

  async function renomear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.editarModulo(
        { moduloId: item.modulo.id, dados: { titulo: titulo.trim() } },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("renomear o módulo", resultado));
      return;
    }
    aoRenomear(resultado.valor);
    setRenomeando(false);
  }

  return (
    <article className="flex flex-col gap-1 rounded-cartao bg-card p-3 md:p-4">
      <header className="flex items-start gap-3 px-2 pt-2 pb-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-redondo bg-background text-sm font-black"
        >
          {numero}
        </span>
        {renomeando ? (
          <form
            className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center"
            onSubmit={(evento) => void renomear(evento)}
          >
            <Input
              aria-label="Título do módulo"
              required
              autoFocus
              value={titulo}
              disabled={enviando}
              onChange={(evento) => setTitulo(evento.target.value)}
              onKeyDown={(evento) => {
                if (evento.key === "Escape") {
                  setTitulo(item.modulo.titulo);
                  setRenomeando(false);
                }
              }}
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={enviando}>
                {enviando ? "Salvando" : "Salvar"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={enviando}
                onClick={() => {
                  setTitulo(item.modulo.titulo);
                  setRenomeando(false);
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-xs font-bold tracking-[.04em] text-muted-foreground uppercase">
              Módulo {numero}
            </p>
            <h3 className="text-lg font-black tracking-[-0.02em]">
              {item.modulo.titulo}
            </h3>
            <p className="text-sm text-muted-foreground">
              {plural(item.aulas.length, "aula", "aulas")}
              {minutos > 0 ? ` · ${formatarDuracao(minutos)}` : ""}
            </p>
          </div>
        )}
        {renomeando ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Ações do módulo ${item.modulo.titulo}`}
              >
                <EllipsisVertical aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setRenomeando(true)}>
                <Pencil aria-hidden />
                Renomear
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={primeiro}
                onSelect={() => aoMoverModulo(-1)}
              >
                <ArrowUp aria-hidden />
                Subir módulo
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={ultimo}
                onSelect={() => aoMoverModulo(1)}
              >
                <ArrowDown aria-hidden />
                Descer módulo
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={aoExcluirModulo}
              >
                <Trash2 aria-hidden />
                Excluir módulo
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>
      {erro === null ? null : <AvisoFalha className="mx-2">{erro}</AvisoFalha>}
      {item.aulas.length === 0 ? (
        <p className="mx-2 rounded-quadro bg-background px-4 py-5 text-sm text-muted-foreground">
          Nenhuma aula neste módulo ainda.
        </p>
      ) : (
        <ol className="flex flex-col">
          {item.aulas.map((aula, indice) => {
            const Icone = iconeDoTipo[aula.rascunho.tipo];
            const situacao = situacaoConteudo(aula.rascunho, aula.publicada);
            return (
              <li
                key={aula.id}
                draggable
                onDragStart={(evento: DragEvent<HTMLLIElement>) => {
                  evento.dataTransfer.effectAllowed = "move";
                  aoArrastar(aula);
                }}
                onDragEnd={() => {
                  aoArrastar(null);
                  setAlvoSoltura(null);
                }}
                onDragOver={(evento) => {
                  if (
                    arrastando === null ||
                    arrastando.moduloId !== aula.moduloId
                  )
                    return;
                  evento.preventDefault();
                  setAlvoSoltura(aula.id);
                }}
                onDragLeave={() => setAlvoSoltura(null)}
                onDrop={(evento) => {
                  evento.preventDefault();
                  setAlvoSoltura(null);
                  aoSoltar(aula);
                }}
                className={cn(
                  "group flex items-center gap-1 rounded-quadro transition-colors",
                  arrastando?.id === aula.id && "opacity-40",
                  alvoSoltura === aula.id && "bg-amarelo",
                )}
              >
                <span
                  aria-hidden
                  className="hidden cursor-grab px-1 text-cinza-200 group-hover:text-foreground md:block"
                >
                  <GripVertical className="size-4" />
                </span>
                <Link
                  to="/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId"
                  params={{ cursoId, moduloId: aula.moduloId, aulaId: aula.id }}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-quadro px-3 py-3 hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-redondo bg-background"
                  >
                    <Icone className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 font-bold">
                      {aula.rascunho.titulo}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {rotuloDoTipo[aula.rascunho.tipo]} ·{" "}
                      {formatarDuracao(aula.rascunho.duracaoMinutos)} ·{" "}
                      {plural(aula.rascunho.blocos.length, "bloco", "blocos")}
                    </span>
                  </span>
                  <SeloSituacao
                    situacao={situacao}
                    curto
                    className="hidden sm:inline-flex"
                  />
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Ações da aula ${aula.rascunho.titulo}`}
                    >
                      <EllipsisVertical aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      disabled={indice === 0}
                      onSelect={() => aoMoverAula(indice, -1)}
                    >
                      <ArrowUp aria-hidden />
                      Subir aula
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={indice === item.aulas.length - 1}
                      onSelect={() => aoMoverAula(indice, 1)}
                    >
                      <ArrowDown aria-hidden />
                      Descer aula
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => aoExcluirAula(aula)}
                    >
                      <Trash2 aria-hidden />
                      Excluir aula
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ol>
      )}
      <div className="px-2 pt-2 pb-1">
        <Button variant="ghost" size="sm" onClick={aoNovaAula}>
          <Plus aria-hidden />
          Nova aula
        </Button>
      </div>
    </article>
  );
}

function NovoModulo({
  cursoId,
  numero,
  aoCriar,
}: {
  cursoId: CursoEditor["id"];
  numero: number;
  aoCriar: (modulo: ModuloEditor) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.criarModulo(
        { cursoId, dados: { titulo: titulo.trim() } },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar o módulo", resultado));
      return;
    }
    aoCriar(resultado.valor);
    setTitulo("");
    setAberto(false);
  }

  if (!aberto)
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex h-16 items-center justify-center gap-2 rounded-cartao border-2 border-dashed border-cinza-100 font-bold text-muted-foreground transition-colors hover:border-cinza-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Plus aria-hidden className="size-5" />
        Novo módulo
      </button>
    );
  return (
    <form
      onSubmit={(evento) => void criar(evento)}
      className="flex flex-col gap-3 rounded-cartao bg-card p-5"
    >
      <Campo id="novo-modulo" rotulo={`Título do módulo ${numero}`}>
        <Input
          id="novo-modulo"
          required
          autoFocus
          value={titulo}
          disabled={enviando}
          onChange={(evento) => setTitulo(evento.target.value)}
        />
      </Campo>
      {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
      <div className="flex gap-2">
        <Button type="submit" disabled={enviando}>
          {enviando ? "Criando" : "Criar módulo"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={enviando}
          onClick={() => setAberto(false)}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function NovaAula({
  modulo,
  aoFechar,
  aoCriar,
}: {
  modulo: ModuloEditor;
  aoFechar: () => void;
  aoCriar: (aula: AulaEditor) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [tipo, setTipo] = useState<TipoAula>("texto");
  const [titulo, setTitulo] = useState("");
  const [duracao, setDuracao] = useState("10");
  const [agenda, setAgenda] = useState<Resultado<
    readonly EventoAoVivoResumo[]
  > | null>(null);
  const [encontroId, setEncontroId] = useState<string>("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function escolherTipo(novo: TipoAula) {
    setTipo(novo);
    if (novo === "ao_vivo" && agenda === null) {
      const lida = await executar((signal) =>
        cliente.eventosAoVivo.agenda({}, { signal }),
      );
      setAgenda(lida);
    }
  }

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    const tituloLimpo = titulo.trim();
    const blocoId = blocoIdSchema.safeParse(crypto.randomUUID());
    if (!blocoId.success) {
      setErro(
        `Não conseguimos criar o primeiro bloco da aula: ${blocoId.error.message}`,
      );
      return;
    }
    const bloco = {
      id: blocoId.data,
      tipo: "texto" as const,
      conteudo: [
        {
          tipo: "paragrafo" as const,
          trechos: [
            {
              texto: "Comece a escrever esta aula.",
              negrito: false,
              italico: false,
            },
          ],
        },
      ],
    };
    const base = {
      titulo: tituloLimpo,
      duracaoMinutos: Number(duracao),
      blocos: [bloco],
    };
    let dados: DadosAula;
    if (tipo === "ao_vivo") {
      const encontro =
        agenda !== null && agenda.ok
          ? agenda.valor.find((item) => item.id === encontroId)
          : undefined;
      if (encontro === undefined) {
        setErro("Escolha o encontro ao vivo desta aula.");
        return;
      }
      dados = { ...base, tipo, encontro };
    } else {
      dados = { ...base, tipo };
    }
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.criarAula(
        { moduloId: modulo.id, dados },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("criar a aula", resultado));
      return;
    }
    aoCriar(resultado.valor);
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
          <DialogTitle>Nova aula</DialogTitle>
          <DialogDescription>
            Em “{modulo.titulo}”. Ela nasce como rascunho e abre no editor.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(evento) => void criar(evento)}
        >
          <fieldset className="flex flex-col gap-2" disabled={enviando}>
            <legend className="mb-2 text-sm font-bold">Formato</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["texto", "video", "ao_vivo"] as const).map((opcao) => {
                const Icone = iconeDoTipo[opcao];
                return (
                  <label
                    key={opcao}
                    className="flex cursor-pointer flex-col items-center gap-2 rounded-quadro border border-border bg-card px-2 py-4 text-sm font-bold has-[:checked]:border-dark has-[:checked]:bg-background has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
                  >
                    <input
                      type="radio"
                      name="tipo-aula"
                      value={opcao}
                      checked={tipo === opcao}
                      onChange={() => void escolherTipo(opcao)}
                      className="sr-only"
                    />
                    <Icone aria-hidden className="size-5" />
                    {rotuloDoTipo[opcao]}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-4" disabled={enviando}>
            <Campo id="nova-aula-titulo" rotulo="Título">
              <Input
                id="nova-aula-titulo"
                required
                autoFocus
                value={titulo}
                onChange={(evento) => setTitulo(evento.target.value)}
              />
            </Campo>
            <Campo id="nova-aula-duracao" rotulo="Duração, em minutos">
              <Input
                id="nova-aula-duracao"
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={duracao}
                onChange={(evento) => setDuracao(evento.target.value)}
                className="max-w-40"
              />
            </Campo>
            {tipo !== "ao_vivo" ? null : agenda === null ? (
              <p role="status" className="text-sm text-muted-foreground">
                Lendo a agenda de encontros…
              </p>
            ) : !agenda.ok ? (
              <AvisoFalha>{motivoDaFalha("ler a agenda", agenda)}</AvisoFalha>
            ) : agenda.valor.length === 0 ? (
              <p className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
                Nenhum encontro marcado. Crie o evento em Eventos antes.
              </p>
            ) : (
              <Campo id="nova-aula-encontro" rotulo="Encontro ao vivo">
                <Select value={encontroId} onValueChange={setEncontroId}>
                  <SelectTrigger id="nova-aula-encontro">
                    <SelectValue placeholder="Escolha o encontro" />
                  </SelectTrigger>
                  <SelectContent>
                    {agenda.valor.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.titulo} · {formatarDiaEHora(item.inicio)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
            )}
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
              {enviando ? "Criando" : "Criar e escrever"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DadosDoCurso({
  curso,
  jornadas,
  aoSalvar,
}: {
  curso: CursoEditor;
  jornadas: readonly Jornada[];
  aoSalvar: (curso: CursoEditor) => void;
}) {
  const { cliente } = Route.useRouteContext();
  const [jornadaId, setJornadaId] = useState<string>(curso.rascunho.jornadaId);
  const [titulo, setTitulo] = useState(curso.rascunho.titulo);
  const [subtitulo, setSubtitulo] = useState(curso.rascunho.subtitulo);
  const [descricao, setDescricao] = useState(curso.rascunho.descricao);
  const [objetivos, setObjetivos] = useState(
    curso.rascunho.objetivos.join("\n"),
  );
  const [duracao, setDuracao] = useState(String(curso.rascunho.duracaoMinutos));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvoEm, setSalvoEm] = useState<string | null>(null);

  const jornada = jornadas.find((item) => item.id === jornadaId);
  const mudou =
    jornadaId !== curso.rascunho.jornadaId ||
    titulo !== curso.rascunho.titulo ||
    subtitulo !== curso.rascunho.subtitulo ||
    descricao !== curso.rascunho.descricao ||
    objetivos !== curso.rascunho.objetivos.join("\n") ||
    duracao !== String(curso.rascunho.duracaoMinutos);

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando || jornada === undefined) return;
    const listaObjetivos = linhas(objetivos);
    if (listaObjetivos.length === 0) {
      setErro("Escreva ao menos um objetivo, um por linha.");
      return;
    }
    const dados: DadosCurso = {
      jornadaId: jornada.id,
      titulo: titulo.trim(),
      subtitulo: subtitulo.trim(),
      descricao: descricao.trim(),
      objetivos: listaObjetivos,
      duracaoMinutos: Number(duracao),
    };
    setEnviando(true);
    setErro(null);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.editarCurso(
        { cursoId: curso.id, dados },
        { signal },
      ),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(motivoDaFalha("salvar os dados do curso", resultado));
      return;
    }
    setSalvoEm(new Date().toISOString());
    aoSalvar(resultado.valor);
  }

  return (
    <form
      onSubmit={(evento) => void salvar(evento)}
      className="flex flex-col gap-4 rounded-cartao bg-card p-5 md:p-6"
      aria-labelledby="titulo-dados"
    >
      <div>
        <RotuloSecao>Catálogo</RotuloSecao>
        <h2 id="titulo-dados" className="text-titulo-3">
          Dados do curso
        </h2>
      </div>
      <fieldset className="flex flex-col gap-4" disabled={enviando}>
        <Campo id="curso-jornada" rotulo="Jornada">
          <Select value={jornadaId} onValueChange={setJornadaId}>
            <SelectTrigger id="curso-jornada">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {jornadas.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <span
                    aria-hidden
                    className={cn(
                      "size-2.5 rounded-redondo",
                      corDoPilar[item.pilar].preenchimento,
                    )}
                  />
                  {item.nome} · {item.tema}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo id="curso-titulo" rotulo="Título">
          <Input
            id="curso-titulo"
            required
            value={titulo}
            onChange={(evento) => setTitulo(evento.target.value)}
          />
        </Campo>
        <Campo id="curso-subtitulo" rotulo="Subtítulo">
          <Input
            id="curso-subtitulo"
            required
            value={subtitulo}
            onChange={(evento) => setSubtitulo(evento.target.value)}
          />
        </Campo>
        <Campo id="curso-descricao" rotulo="Descrição">
          <Textarea
            id="curso-descricao"
            required
            rows={4}
            value={descricao}
            onChange={(evento) => setDescricao(evento.target.value)}
          />
        </Campo>
        <Campo id="curso-objetivos" rotulo="Objetivos" dica="Um por linha.">
          <Textarea
            id="curso-objetivos"
            required
            rows={4}
            aria-describedby="curso-objetivos-dica"
            value={objetivos}
            onChange={(evento) => setObjetivos(evento.target.value)}
          />
        </Campo>
        <Campo
          id="curso-duracao"
          rotulo="Duração no catálogo, em minutos"
          dica="O que o aluno vê no cartão do curso."
        >
          <Input
            id="curso-duracao"
            type="number"
            inputMode="numeric"
            min={1}
            required
            aria-describedby="curso-duracao-dica"
            value={duracao}
            onChange={(evento) => setDuracao(evento.target.value)}
            className="max-w-40"
          />
        </Campo>
      </fieldset>
      {erro === null ? null : <AvisoFalha>{erro}</AvisoFalha>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={enviando || !mudou}>
          {enviando ? "Salvando" : "Salvar dados"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {mudou
            ? "Há mudanças não salvas."
            : salvoEm === null
              ? ""
              : "Salvo no rascunho. Publique para o aluno ver."}
        </p>
      </div>
    </form>
  );
}
