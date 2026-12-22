import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import { Link, createFileRoute, useBlocker } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Copy,
  EllipsisVertical,
  GripVertical,
  LoaderCircle,
  Plus,
  Radio,
  Trash2,
  Upload,
} from "lucide-react";

import {
  aulaIdSchema,
  cursoIdSchema,
  moduloIdSchema,
  type AulaEditor,
  type ClienteContrato,
  type CursoEditor,
  type DadosAula,
  type Jornada,
  type ModuloEditor,
  type VersaoConteudoId,
} from "@mind/contrato";

import { ConteudoDoBloco } from "@/componentes/plataforma/editor-aula/bloco";
import {
  descricaoDoTipo,
  duplicar,
  novoBloco,
  paraContrato,
  paraEdicao,
  resumoDoBloco,
  tiposDeBloco,
  type BlocoEmEdicao,
  type Pendencia,
  type TipoBloco,
} from "@/componentes/plataforma/editor-aula/blocos";
import {
  AvisoFalha,
  FalhaDaTela,
  RotuloSecao,
} from "@/componentes/plataforma/estados";
import { SeloSituacao } from "@/componentes/plataforma/selo-situacao";
import { Badge } from "@/componentes/ui/badge";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/componentes/ui/dropdown-menu";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/componentes/ui/popover";
import { lerTodasAsJornadas, lerTodosOsCursos } from "@/lib/conteudo-paginado";
import { executar, motivoDaFalha, type Resultado } from "@/lib/chamada";
import { formatarDiaEHora, formatarHora, plural } from "@/lib/formato";
import { situacaoConteudo } from "@/lib/situacao-conteudo";
import { cn } from "@/lib/utils";

export interface Contexto {
  readonly aula: AulaEditor;
  readonly curso: CursoEditor;
  readonly modulo: ModuloEditor;
  readonly jornada: Jornada;
  readonly irmas: readonly AulaEditor[];
}

const naoEncontrada = (mensagem: string) =>
  ({ ok: false, codigo: "NAO_ENCONTRADO", mensagem }) as const;

const lerAula = async (
  cliente: ClienteContrato,
  params: {
    cursoId: CursoEditor["id"];
    moduloId: ModuloEditor["id"];
    aulaId: AulaEditor["id"];
  },
): Promise<Resultado<Contexto>> => {
  const [aulas, cursos, modulos, jornadas] = await Promise.all([
    executar((signal) =>
      cliente.conteudoGestao.listarAulas(
        { moduloId: params.moduloId },
        { signal },
      ),
    ),
    lerTodosOsCursos(cliente),
    executar((signal) =>
      cliente.conteudoGestao.listarModulos(
        { cursoId: params.cursoId },
        { signal },
      ),
    ),
    lerTodasAsJornadas(cliente),
  ]);
  if (!aulas.ok) return aulas;
  if (!cursos.ok) return cursos;
  if (!modulos.ok) return modulos;
  if (!jornadas.ok) return jornadas;
  const aula = aulas.valor.find((item) => item.id === params.aulaId);
  if (aula === undefined) return naoEncontrada("A aula não está no módulo.");
  const curso = cursos.valor.find((item) => item.id === params.cursoId);
  if (curso === undefined) return naoEncontrada("O curso não existe mais.");
  const modulo = modulos.valor.find((item) => item.id === params.moduloId);
  if (modulo === undefined) return naoEncontrada("O módulo não existe mais.");
  const jornada = jornadas.valor.find(
    (item) => item.id === curso.rascunho.jornadaId,
  );
  if (jornada === undefined)
    return naoEncontrada("A jornada do curso não existe mais.");
  return {
    ok: true,
    valor: {
      aula,
      curso,
      modulo,
      jornada,
      irmas: [...aulas.valor].sort((a, b) => a.posicao - b.posicao),
    },
  };
};

export const Route = createFileRoute(
  "/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId",
)({
  // A tela copia os dados para editar; sem cache, quem volta vê o que mudou.
  gcTime: 0,
  loader: async ({ context: { cliente }, params }) => {
    const cursoId = cursoIdSchema.safeParse(params.cursoId);
    const moduloId = moduloIdSchema.safeParse(params.moduloId);
    const aulaId = aulaIdSchema.safeParse(params.aulaId);
    if (!cursoId.success || !moduloId.success || !aulaId.success)
      return naoEncontrada("Endereço de aula inválido.");
    return lerAula(cliente, {
      cursoId: cursoId.data,
      moduloId: moduloId.data,
      aulaId: aulaId.data,
    });
  },
  head: () => ({ meta: [{ title: "Editor de aula · Plataforma" }] }),
  component: TelaAula,
});

function TelaAula() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok) return <FalhaDaTela titulo="a aula" falha={leitura} />;
  // A chave reinicia o editor ao trocar de aula pela navegação do módulo.
  return <EditorAula key={leitura.valor.aula.id} {...leitura.valor} />;
}

type Envio =
  | { readonly fase: "parado" }
  | { readonly fase: "salvando" }
  | { readonly fase: "publicando" }
  | { readonly fase: "salvo"; readonly em: string }
  | { readonly fase: "publicado"; readonly em: string }
  | { readonly fase: "falhou"; readonly motivo: string };

const dadosDaAula = (
  aula: AulaEditor["rascunho"],
): {
  readonly titulo: string;
  readonly duracao: string;
  readonly tipo: AulaEditor["rascunho"]["tipo"];
  readonly blocos: readonly BlocoEmEdicao[];
} => ({
  titulo: aula.titulo,
  duracao: String(aula.duracaoMinutos),
  tipo: aula.tipo,
  blocos: aula.blocos.map(paraEdicao),
});

function EditorAula({
  aula: aulaInicial,
  curso,
  modulo,
  jornada,
  irmas,
}: Contexto) {
  const { cliente, enviarUpload } = Route.useRouteContext();
  const [aula, setAula] = useState(aulaInicial);
  const [salvo, setSalvo] = useState(() => dadosDaAula(aulaInicial.rascunho));
  const [titulo, setTitulo] = useState(salvo.titulo);
  const [duracao, setDuracao] = useState(salvo.duracao);
  const [tipo, setTipo] = useState(salvo.tipo);
  const [blocos, setBlocos] = useState<readonly BlocoEmEdicao[]>(salvo.blocos);
  const [envio, setEnvio] = useState<Envio>({ fase: "parado" });
  const [pendencias, setPendencias] = useState<readonly Pendencia[]>([]);
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [alvo, setAlvo] = useState<number | null>(null);
  const focoPendente = useRef<string | null>(null);

  const alterado =
    titulo !== salvo.titulo ||
    duracao !== salvo.duracao ||
    tipo !== salvo.tipo ||
    JSON.stringify(blocos) !== JSON.stringify(salvo.blocos);
  const ocupado = envio.fase === "salvando" || envio.fase === "publicando";
  const situacao = situacaoConteudo(aula.rascunho, aula.publicada);
  const indice = irmas.findIndex((item) => item.id === aula.id);
  const anterior = indice > 0 ? irmas[indice - 1] : undefined;
  const proxima = indice >= 0 ? irmas[indice + 1] : undefined;

  const bloqueio = useBlocker({
    shouldBlockFn: () => alterado || ocupado,
    enableBeforeUnload: alterado || ocupado,
    withResolver: true,
  });

  useEffect(() => {
    if (focoPendente.current === null) return;
    const alvoFoco = document.getElementById(focoPendente.current);
    focoPendente.current = null;
    if (alvoFoco === null) return;
    alvoFoco.scrollIntoView({ block: "center", behavior: "smooth" });
    const editavel = alvoFoco.querySelector<HTMLElement>(
      "[contenteditable=true], textarea, input",
    );
    if (editavel !== null) editavel.focus({ preventScroll: true });
  }, [blocos]);

  function mudarBloco(atualizado: BlocoEmEdicao) {
    setBlocos((atuais) =>
      atuais.map((bloco) => (bloco.id === atualizado.id ? atualizado : bloco)),
    );
    setPendencias((atuais) =>
      atuais.filter((pendencia) => pendencia.blocoId !== atualizado.id),
    );
    if (envio.fase !== "salvando" && envio.fase !== "publicando")
      setEnvio({ fase: "parado" });
  }

  function inserir(posicao: number, tipoNovo: TipoBloco) {
    const bloco = novoBloco(tipoNovo);
    if (bloco === null) return;
    focoPendente.current = `contorno-${bloco.id}`;
    setBlocos((atuais) => [
      ...atuais.slice(0, posicao),
      bloco,
      ...atuais.slice(posicao),
    ]);
  }

  function mover(de: number, para: number) {
    setBlocos((atuais) => {
      const movido = atuais[de];
      if (movido === undefined || para < 0 || para >= atuais.length)
        return atuais;
      const sem = atuais.filter((_bloco, posicao) => posicao !== de);
      return [...sem.slice(0, para), movido, ...sem.slice(para)];
    });
  }

  function remover(posicao: number) {
    setBlocos((atuais) => atuais.filter((_bloco, item) => item !== posicao));
  }

  function montar(): DadosAula | string {
    const montados = paraContrato(blocos);
    if (!montados.ok) {
      setPendencias(montados.pendencias);
      return montados.pendencias.length === 0
        ? "A aula precisa de ao menos um bloco."
        : `Falta completar ${plural(montados.pendencias.length, "bloco", "blocos")}. Veja as marcações em cada um.`;
    }
    const minutos = Number(duracao);
    if (!Number.isInteger(minutos) || minutos <= 0)
      return "A duração precisa ser um número inteiro de minutos.";
    if (titulo.trim() === "") return "Dê um título à aula.";
    const base = {
      titulo: titulo.trim(),
      duracaoMinutos: minutos,
      blocos: montados.blocos,
    };
    if (aula.rascunho.tipo === "ao_vivo")
      return { ...base, tipo: "ao_vivo", encontro: aula.rascunho.encontro };
    return { ...base, tipo: tipo === "ao_vivo" ? "texto" : tipo };
  }

  async function salvar(): Promise<AulaEditor | null> {
    const dados = montar();
    if (typeof dados === "string") {
      setEnvio({ fase: "falhou", motivo: dados });
      return null;
    }
    setEnvio({ fase: "salvando" });
    setPendencias([]);
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.salvarRascunho(
        { aulaId: aula.id, dados },
        { signal },
      ),
    );
    if (!resultado.ok) {
      setEnvio({
        fase: "falhou",
        motivo: motivoDaFalha("salvar o rascunho", resultado),
      });
      return null;
    }
    setAula(resultado.valor);
    setSalvo({ titulo, duracao, tipo, blocos });
    setEnvio({ fase: "salvo", em: new Date().toISOString() });
    return resultado.valor;
  }

  async function publicar() {
    if (ocupado) return;
    const base = alterado ? await salvar() : aula;
    if (base === null) return;
    setEnvio({ fase: "publicando" });
    const resultado = await executar((signal) =>
      cliente.conteudoGestao.publicarAula({ aulaId: base.id }, { signal }),
    );
    if (!resultado.ok) {
      setEnvio({
        fase: "falhou",
        motivo: motivoDaFalha("publicar a aula", resultado),
      });
      return;
    }
    setAula({
      ...base,
      publicada: base.rascunho,
      versaoPublicadaId: resultado.valor.versaoId,
    });
    setEnvio({ fase: "publicado", em: new Date().toISOString() });
  }

  useEffect(() => {
    const atalho = (evento: KeyboardEvent) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key === "s") {
        evento.preventDefault();
        if (!ocupado && alterado) void salvar();
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  });

  const pendenciaDe = (bloco: BlocoEmEdicao) =>
    pendencias.find((item) => item.blocoId === bloco.id);

  return (
    <div className="flex flex-col">
      <BarraDoEditor
        curso={curso}
        modulo={modulo}
        situacao={situacao}
        alterado={alterado}
        envio={envio}
        aoSalvar={() => void salvar()}
        aoPublicar={() => void publicar()}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <article
          aria-label="Conteúdo da aula"
          className="mx-auto flex w-full max-w-[760px] min-w-0 flex-col gap-2"
        >
          <p className="rotulo">
            {jornada.nome} · Módulo {modulo.posicao} · Aula{" "}
            {indice >= 0 ? indice + 1 : ""}
          </p>
          <Label htmlFor="aula-titulo" className="sr-only">
            Título da aula
          </Label>
          <textarea
            id="aula-titulo"
            rows={1}
            value={titulo}
            placeholder="Título da aula"
            onChange={(evento) => setTitulo(evento.target.value)}
            className="w-full resize-none bg-transparent text-titulo-2 text-balance outline-none [field-sizing:content] placeholder:text-cinza-200 max-md:min-h-11 md:text-titulo-1"
          />
          <div className="flex flex-wrap items-center gap-2 pb-6">
            {aula.rascunho.tipo === "ao_vivo" ? (
              <Badge variant="secondary" className="h-9 gap-2 px-4">
                <Radio aria-hidden />
                Ao vivo · {aula.rascunho.encontro.titulo},{" "}
                {formatarDiaEHora(aula.rascunho.encontro.inicio)}
              </Badge>
            ) : (
              <div
                role="radiogroup"
                aria-label="Formato da aula"
                className="flex rounded-pilula bg-card p-1"
              >
                {(["texto", "video"] as const).map((opcao) => (
                  <button
                    key={opcao}
                    type="button"
                    role="radio"
                    aria-checked={tipo === opcao}
                    onClick={() => setTipo(opcao)}
                    className="h-11 cursor-pointer rounded-pilula px-4 text-sm font-bold text-muted-foreground aria-checked:bg-dark aria-checked:text-light md:h-9"
                  >
                    {opcao === "texto" ? "Leitura" : "Vídeo"}
                  </button>
                ))}
              </div>
            )}
            <label className="flex h-11 items-center gap-2 rounded-pilula bg-card pr-2 pl-4 text-sm font-bold">
              Duração
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={duracao}
                onChange={(evento) => setDuracao(evento.target.value)}
                className="h-8 w-16 border-0 bg-background px-2 text-center"
              />
              min
            </label>
            <span className="text-sm text-muted-foreground">
              {plural(blocos.length, "bloco", "blocos")}
            </span>
          </div>

          <ol className="flex flex-col">
            <li>
              <Inseridor aoEscolher={(novo) => inserir(0, novo)} />
            </li>
            {blocos.map((bloco, posicao) => (
              <li
                key={bloco.id}
                onDragOver={(evento: DragEvent<HTMLLIElement>) => {
                  if (arrastando === null) return;
                  evento.preventDefault();
                  setAlvo(posicao);
                }}
                onDrop={(evento) => {
                  evento.preventDefault();
                  if (arrastando !== null) mover(arrastando, posicao);
                  setArrastando(null);
                  setAlvo(null);
                }}
              >
                <BlocoNaTela
                  bloco={bloco}
                  posicao={posicao}
                  total={blocos.length}
                  arrastando={arrastando === posicao}
                  alvo={alvo === posicao && arrastando !== posicao}
                  pendencia={pendenciaDe(bloco)}
                  aoArrastar={(ativo) => {
                    setArrastando(ativo ? posicao : null);
                    if (!ativo) setAlvo(null);
                  }}
                  aoMover={(para) => mover(posicao, para)}
                  aoDuplicar={() => {
                    const copia = duplicar(bloco);
                    if (copia === null) return;
                    setBlocos((atuais) => [
                      ...atuais.slice(0, posicao + 1),
                      copia,
                      ...atuais.slice(posicao + 1),
                    ]);
                  }}
                  aoRemover={() => remover(posicao)}
                >
                  <ConteudoDoBloco
                    bloco={bloco}
                    pilar={jornada.pilar}
                    cliente={cliente}
                    enviarUpload={enviarUpload}
                    aoMudar={mudarBloco}
                  />
                </BlocoNaTela>
                <Inseridor aoEscolher={(novo) => inserir(posicao + 1, novo)} />
              </li>
            ))}
          </ol>

          <section
            aria-labelledby="titulo-adicionar"
            className="mt-6 flex flex-col gap-3 rounded-cartao bg-card p-5"
          >
            <h2 id="titulo-adicionar" className="font-black">
              Adicionar ao fim da aula
            </h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tiposDeBloco.map((item) => (
                <li key={item.tipo}>
                  <button
                    type="button"
                    onClick={() => inserir(blocos.length, item.tipo)}
                    className="flex h-full w-full cursor-pointer flex-col items-start gap-1 rounded-quadro bg-background p-3 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <item.Icone aria-hidden className="size-5" />
                    <span className="text-sm font-bold">{item.rotulo}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <nav
            aria-label="Outras aulas do módulo"
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between"
          >
            {anterior === undefined ? (
              <span />
            ) : (
              <Button variant="outline" asChild>
                <Link
                  to="/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId"
                  params={{
                    cursoId: curso.id,
                    moduloId: modulo.id,
                    aulaId: anterior.id,
                  }}
                >
                  <ChevronLeft aria-hidden />
                  <span className="max-w-[24ch] truncate">
                    {anterior.rascunho.titulo}
                  </span>
                </Link>
              </Button>
            )}
            {proxima === undefined ? null : (
              <Button variant="outline" asChild>
                <Link
                  to="/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId"
                  params={{
                    cursoId: curso.id,
                    moduloId: modulo.id,
                    aulaId: proxima.id,
                  }}
                >
                  <span className="max-w-[24ch] truncate">
                    {proxima.rascunho.titulo}
                  </span>
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            )}
          </nav>
        </article>

        <PainelLateral
          aula={aula}
          blocos={blocos}
          pendencias={pendencias}
          irmas={irmas}
          curso={curso}
          modulo={modulo}
          cliente={cliente}
        />
      </div>

      {bloqueio.status === "blocked" ? (
        <Dialog
          open
          onOpenChange={(abrir) => {
            if (!abrir) bloqueio.reset();
          }}
        >
          <DialogContent showCloseButton={false} className="md:max-w-md">
            <DialogHeader>
              <DialogTitle>Sair sem salvar?</DialogTitle>
              <DialogDescription>
                {ocupado
                  ? "A aula ainda está sendo enviada. Se sair agora, você não verá se deu certo."
                  : "As mudanças desta aula ainda não foram salvas no rascunho. Se sair agora, elas se perdem."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={bloqueio.reset}>
                Continuar editando
              </Button>
              <Button variant="destructive" onClick={bloqueio.proceed}>
                Sair sem salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function BarraDoEditor({
  curso,
  modulo,
  situacao,
  alterado,
  envio,
  aoSalvar,
  aoPublicar,
}: {
  curso: CursoEditor;
  modulo: ModuloEditor;
  situacao: ReturnType<typeof situacaoConteudo>;
  alterado: boolean;
  envio: Envio;
  aoSalvar: () => void;
  aoPublicar: () => void;
}) {
  const ocupado = envio.fase === "salvando" || envio.fase === "publicando";
  const nadaAPublicar = !alterado && situacao === "publicado";
  return (
    <div className="z-20 -mx-5 flex flex-col gap-3 bg-background/95 px-5 py-3 backdrop-blur md:sticky md:top-0 md:-mx-10 md:px-10 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link
            to="/plataforma/cursos/$cursoId"
            params={{ cursoId: curso.id }}
            aria-label={`Voltar ao curso ${curso.rascunho.titulo}`}
          >
            <ChevronLeft aria-hidden />
          </Link>
        </Button>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold">
            {curso.rascunho.titulo}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {modulo.titulo}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <p
          role="status"
          className="mr-1 flex items-center gap-1.5 text-sm text-muted-foreground"
        >
          {envio.fase === "salvando" ? (
            <>
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Salvando
            </>
          ) : envio.fase === "publicando" ? (
            <>
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Publicando
            </>
          ) : alterado ? (
            <>
              <span aria-hidden className="size-2 rounded-redondo bg-coral" />
              Mudanças não salvas
            </>
          ) : envio.fase === "salvo" ? (
            <>
              <CircleCheck aria-hidden className="size-4 text-check" />
              Rascunho salvo às {formatarHora(envio.em)}
            </>
          ) : envio.fase === "publicado" ? (
            <>
              <CircleCheck aria-hidden className="size-4 text-check" />
              Publicada às {formatarHora(envio.em)}
            </>
          ) : null}
        </p>
        <SeloSituacao situacao={situacao} curto />
        <Button
          variant="outline"
          size="sm"
          disabled={ocupado || !alterado}
          onClick={aoSalvar}
          title="Ctrl+S"
        >
          Salvar
        </Button>
        <Button
          size="sm"
          disabled={ocupado || nadaAPublicar}
          onClick={aoPublicar}
        >
          <Upload aria-hidden />
          {alterado ? "Salvar e publicar" : "Publicar"}
        </Button>
      </div>
      {envio.fase === "falhou" ? (
        <AvisoFalha className="lg:basis-full">{envio.motivo}</AvisoFalha>
      ) : null}
    </div>
  );
}

function Inseridor({ aoEscolher }: { aoEscolher: (tipo: TipoBloco) => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="group/inserir relative flex items-center justify-center">
      <span
        aria-hidden
        className="absolute inset-x-0 top-1/2 h-px bg-transparent transition-colors group-hover/inserir:bg-cinza-100 group-has-[[data-state=open]]/inserir:bg-cinza-100"
      />
      <Popover open={aberto} onOpenChange={setAberto}>
        <PopoverTrigger
          aria-label="Inserir bloco aqui"
          className="relative grid size-11 cursor-pointer place-items-center rounded-redondo bg-background text-muted-foreground opacity-0 transition-opacity group-hover/inserir:opacity-100 hover:bg-dark hover:text-light focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-dark data-[state=open]:text-light data-[state=open]:opacity-100 max-md:opacity-60 md:size-8"
        >
          <Plus aria-hidden className="size-4" />
        </PopoverTrigger>
        <PopoverContent align="center" className="w-72 p-2">
          <p className="px-3 pt-2 pb-1 text-xs font-bold tracking-[.04em] text-muted-foreground uppercase">
            Inserir bloco
          </p>
          <ul className="flex flex-col">
            {tiposDeBloco.map((item) => (
              <li key={item.tipo}>
                <button
                  type="button"
                  onClick={() => {
                    setAberto(false);
                    aoEscolher(item.tipo);
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-quadro px-3 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-quadro bg-background"
                  >
                    <item.Icone className="size-4" />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-sm font-bold">{item.rotulo}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.descricao}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function BlocoNaTela({
  bloco,
  posicao,
  total,
  arrastando,
  alvo,
  pendencia,
  aoArrastar,
  aoMover,
  aoDuplicar,
  aoRemover,
  children,
}: {
  bloco: BlocoEmEdicao;
  posicao: number;
  total: number;
  arrastando: boolean;
  alvo: boolean;
  pendencia: Pendencia | undefined;
  aoArrastar: (ativo: boolean) => void;
  aoMover: (para: number) => void;
  aoDuplicar: () => void;
  aoRemover: () => void;
  children: ReactNode;
}) {
  const [pegando, setPegando] = useState(false);
  const descricao = descricaoDoTipo(bloco.tipo);
  return (
    <section
      id={`contorno-${bloco.id}`}
      aria-label={`${descricao.rotulo}, bloco ${posicao + 1} de ${total}`}
      draggable={pegando}
      onDragStart={(evento) => {
        evento.dataTransfer.effectAllowed = "move";
        aoArrastar(true);
      }}
      onDragEnd={() => {
        setPegando(false);
        aoArrastar(false);
      }}
      className={cn(
        "group/bloco relative scroll-mt-48 rounded-cartao transition-[opacity,box-shadow] md:-ml-14 md:pl-14",
        arrastando && "opacity-40",
        alvo && "shadow-[0_-4px_0_0_var(--color-dark)]",
        pendencia !== undefined &&
          "ring-2 ring-coral ring-offset-4 ring-offset-background",
      )}
    >
      <div className="mb-2 flex items-center gap-1 md:absolute md:top-0 md:left-0 md:mb-0 md:w-14 md:flex-col md:items-start md:gap-0.5 md:opacity-0 md:transition-opacity md:group-focus-within/bloco:opacity-100 md:group-hover/bloco:opacity-100 md:has-[[data-state=open]]:opacity-100">
        <button
          type="button"
          aria-label={`Arrastar o bloco ${descricao.rotulo}`}
          title="Arraste para mover"
          onPointerDown={() => setPegando(true)}
          onPointerUp={() => setPegando(false)}
          className="hidden size-8 cursor-grab place-items-center rounded-quadro text-muted-foreground hover:bg-muted active:cursor-grabbing md:grid"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-pilula bg-card px-3 py-1 text-xs font-bold text-muted-foreground md:hidden">
          <descricao.Icone aria-hidden className="size-3.5" />
          {descricao.rotulo}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Opções do bloco ${descricao.rotulo}`}
              className="ml-auto grid size-11 cursor-pointer place-items-center rounded-quadro text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:ml-0 md:size-8"
            >
              <EllipsisVertical aria-hidden className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel className="flex items-center gap-2">
              <descricao.Icone aria-hidden className="size-4" />
              {descricao.rotulo}
            </DropdownMenuLabel>
            <DropdownMenuItem
              disabled={posicao === 0}
              onSelect={() => aoMover(posicao - 1)}
            >
              <ArrowUp aria-hidden />
              Subir
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={posicao === total - 1}
              onSelect={() => aoMover(posicao + 1)}
            >
              <ArrowDown aria-hidden />
              Descer
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={aoDuplicar}>
              <Copy aria-hidden />
              Duplicar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={total === 1}
              onSelect={aoRemover}
            >
              <Trash2 aria-hidden />
              Remover bloco
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {children}
      {pendencia === undefined ? null : (
        <p role="alert" className="mt-3 text-sm font-bold text-coral-escuro">
          {pendencia.mensagem}
        </p>
      )}
    </section>
  );
}

function PainelLateral({
  aula,
  blocos,
  pendencias,
  irmas,
  curso,
  modulo,
  cliente,
}: {
  aula: AulaEditor;
  blocos: readonly BlocoEmEdicao[];
  pendencias: readonly Pendencia[];
  irmas: readonly AulaEditor[];
  curso: CursoEditor;
  modulo: ModuloEditor;
  cliente: ClienteContrato;
}) {
  return (
    <aside className="flex flex-col gap-4 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto">
      <section
        aria-labelledby="titulo-publicacao"
        className="flex flex-col gap-3 rounded-cartao bg-card p-5"
      >
        <RotuloSecao>Publicação</RotuloSecao>
        <h2 id="titulo-publicacao" className="sr-only">
          Publicação
        </h2>
        <p className="text-sm">
          {aula.versaoPublicadaId === null
            ? "Esta aula nunca foi publicada. O aluno ainda não a vê."
            : situacaoConteudo(aula.rascunho, aula.publicada) === "publicado"
              ? "O aluno vê exatamente o que está aqui."
              : "O aluno vê a versão publicada anterior até você publicar de novo."}
        </p>
        <NoTutor
          cliente={cliente}
          aulaId={aula.id}
          versaoId={aula.versaoPublicadaId}
        />
      </section>

      <section
        aria-labelledby="titulo-indice"
        className="flex flex-col gap-2 rounded-cartao bg-card p-5"
      >
        <RotuloSecao>Nesta aula</RotuloSecao>
        <h2 id="titulo-indice" className="sr-only">
          Índice dos blocos
        </h2>
        <ol className="flex flex-col">
          {blocos.map((bloco, posicao) => {
            const descricao = descricaoDoTipo(bloco.tipo);
            const pendente = pendencias.some(
              (pendencia) => pendencia.blocoId === bloco.id,
            );
            return (
              <li key={bloco.id}>
                <a
                  href={`#contorno-${bloco.id}`}
                  className="flex items-center gap-3 rounded-quadro px-2 py-2 text-sm hover:bg-background max-md:min-h-11"
                >
                  <span className="w-5 shrink-0 text-right text-xs font-bold text-muted-foreground">
                    {posicao + 1}
                  </span>
                  <descricao.Icone aria-hidden className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    {resumoDoBloco(bloco)}
                  </span>
                  {pendente ? (
                    <span
                      className="size-2 shrink-0 rounded-redondo bg-coral"
                      aria-label="Falta completar"
                    />
                  ) : null}
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      <section
        aria-labelledby="titulo-modulo"
        className="flex flex-col gap-2 rounded-cartao bg-card p-5"
      >
        <RotuloSecao>Módulo</RotuloSecao>
        <h2 id="titulo-modulo" className="font-black">
          {modulo.titulo}
        </h2>
        <ol className="flex flex-col">
          {irmas.map((irma, posicao) => {
            const atual = irma.id === aula.id;
            return (
              <li key={irma.id}>
                <Link
                  to="/plataforma/cursos/$cursoId/modulos/$moduloId/aulas/$aulaId"
                  params={{
                    cursoId: curso.id,
                    moduloId: modulo.id,
                    aulaId: irma.id,
                  }}
                  aria-current={atual ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-quadro px-2 py-2 text-sm hover:bg-background max-md:min-h-11",
                    atual && "bg-background font-bold",
                  )}
                >
                  <span className="w-5 shrink-0 text-right text-xs font-bold text-muted-foreground">
                    {posicao + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {irma.rascunho.titulo}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </aside>
  );
}

/**
 * Se o tutor já indexou a versão publicada exata. Lê uma vez ao abrir e de
 * novo quando uma publicação nova muda a versão; sem consultas repetidas.
 */
function NoTutor({
  cliente,
  aulaId,
  versaoId,
}: {
  cliente: ClienteContrato;
  aulaId: AulaEditor["id"];
  versaoId: VersaoConteudoId | null;
}) {
  const [leitura, setLeitura] = useState<{
    readonly versaoId: VersaoConteudoId;
    readonly resultado: Resultado<"indexada" | "nao_confirmada">;
  } | null>(null);
  useEffect(() => {
    if (versaoId === null) return;
    let ativa = true;
    void executar((signal) =>
      cliente.tutor.situacaoIndexacaoAula({ aulaId, versaoId }, { signal }),
    ).then((resultado) => {
      if (!ativa) return;
      setLeitura({
        versaoId,
        resultado: resultado.ok
          ? { ok: true, valor: resultado.valor.situacao }
          : resultado,
      });
    });
    return () => {
      ativa = false;
    };
  }, [cliente, aulaId, versaoId]);
  const atual =
    leitura !== null && leitura.versaoId === versaoId
      ? leitura.resultado
      : null;
  return (
    <div
      role="status"
      className="flex flex-col gap-1.5 rounded-quadro bg-background p-3 text-sm"
    >
      <span className="font-bold">No tutor</span>
      {versaoId === null ? (
        <span className="text-muted-foreground">
          O tutor só responde com aulas publicadas.
        </span>
      ) : atual === null ? (
        <span className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Perguntando ao tutor
        </span>
      ) : !atual.ok ? (
        <span className="font-bold text-coral-escuro">
          {motivoDaFalha("ler a situação no tutor", atual)}
        </span>
      ) : atual.valor === "indexada" ? (
        <span className="flex items-center gap-2">
          <CircleCheck aria-hidden className="size-4 text-check" />
          Indexada: o tutor já usa esta versão.
        </span>
      ) : (
        <span className="text-muted-foreground">
          Ainda não confirmada. O tutor indexa depois de cada publicação.
        </span>
      )}
    </div>
  );
}
