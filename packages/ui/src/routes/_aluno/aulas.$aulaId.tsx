import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Link,
  createFileRoute,
  notFound,
  useLocation,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  FileText,
  ListTree,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Video,
} from "lucide-react";

import { aulaIdSchema, type BlocoAula, type Certificado } from "@mind/contrato";

import {
  BlocoAplique,
  BlocoCitacao,
  BlocoImagem,
  BlocoMaterial,
  BlocoReflita,
  BlocoTexto,
} from "@/componentes/blocos";
import {
  useConclusaoAula,
  type EstadoConclusao,
} from "../../componentes/conclusao-aula";
import { EtiquetaJornada } from "@/componentes/pilar";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { SumarioCurso } from "@/componentes/sumario-curso";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/componentes/ui/sheet";
import { PlayerAula } from "@/componentes/video";
import { chamar } from "@/contrato/erros";
import { formatarDuracao } from "@/lib/formato";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_aluno/aulas/$aulaId")({
  params: {
    parse: (params) => ({ aulaId: aulaIdSchema.parse(params.aulaId) }),
    stringify: (params) => ({ aulaId: params.aulaId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const aula = await chamar(cliente.conteudo.aula({ aulaId: params.aulaId }));
    if (!aula.ok && aula.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!aula.ok) throw new Error(aula.mensagem);
    const [progresso, meu, detalhe, progressoCurso] = await Promise.all([
      cliente.progresso.daAula({ aulaId: params.aulaId }),
      cliente.progresso.meu(),
      cliente.conteudo.curso({ cursoId: aula.valor.curso.id }),
      cliente.progresso.doCurso({ cursoId: aula.valor.curso.id }),
    ]);
    return {
      ...aula.valor,
      progresso,
      detalhe,
      progressoCurso,
      reflexoes: meu.reflexoes.filter(
        (reflexao) => reflexao.aulaId === params.aulaId,
      ),
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined
            ? "Aula · Trilhas"
            : `${loaderData.aula.titulo} · Trilhas`,
      },
    ],
  }),
  component: TelaAula,
});

type Passo = "aprender" | "aplicar" | "refletir";

const PASSOS: Readonly<Record<Passo, string>> = {
  aprender: "Aprender",
  aplicar: "Aplicar",
  refletir: "Refletir",
};

const passoDo = (bloco: BlocoAula): Passo =>
  bloco.tipo === "aplique"
    ? "aplicar"
    : bloco.tipo === "reflita"
      ? "refletir"
      : "aprender";

/**
 * Os blocos ficam na ordem que o editor gravou. Cada passo ganha um título
 * na primeira vez que aparece; um bloco que volta a um passo já aberto
 * segue no grupo de onde está, sem reordenar nada.
 */
const agruparPorPasso = (blocos: readonly BlocoAula[]) => {
  const grupos: { passo: Passo; blocos: BlocoAula[] }[] = [];
  for (const bloco of blocos) {
    const passo = passoDo(bloco);
    const atual = grupos.at(-1);
    if (
      atual === undefined ||
      (atual.passo !== passo && !grupos.some((grupo) => grupo.passo === passo))
    ) {
      grupos.push({ passo, blocos: [bloco] });
    } else {
      atual.blocos.push(bloco);
    }
  }
  return grupos;
};

/** Aprender, aplicar, refletir é estrutura visível (docs/design.md, princípio 5). */
function Etapa({
  id,
  numero,
  titulo,
  children,
}: {
  id: string;
  numero: number;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className="flex scroll-mt-32 flex-col gap-6"
    >
      <h2 id={`${id}-titulo`} className="flex items-center gap-3 text-titulo-3">
        <span
          aria-hidden
          className="grid size-8 place-items-center rounded-redondo bg-primary text-sm font-black text-primary-foreground"
        >
          {numero}
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/**
 * Índice discreto das etapas, fixo no topo enquanto a aula rola. Marca a
 * etapa que está no alto da tela; quem avisa é o navegador, ao cruzar cada
 * seção, sem medir a rolagem.
 */
function IndiceEtapas({ passos }: { passos: readonly Passo[] }) {
  const [atual, setAtual] = useState<Passo | null>(null);
  const chave = passos.join(",");
  useEffect(() => {
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (!entrada.isIntersecting) continue;
          const passo = passos.find((item) => item === entrada.target.id);
          if (passo !== undefined) setAtual(passo);
        }
      },
      { rootMargin: "-96px 0px -65% 0px" },
    );
    for (const passo of passos) {
      const secao = document.getElementById(passo);
      if (secao !== null) observador.observe(secao);
    }
    return () => observador.disconnect();
    // A lista muda só quando a aula muda; `chave` a representa.
  }, [chave]);
  return (
    <nav
      aria-label="Etapas da aula"
      className="sticky top-[72px] z-20 md:top-0 -mx-2 -my-4 bg-background/95 px-2 backdrop-blur"
    >
      <ol className="flex gap-5">
        {passos.map((passo, indice) => (
          <li key={passo}>
            <a
              href={`#${passo}`}
              aria-current={atual === passo ? "location" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 border-b-2 border-transparent text-sm font-bold text-muted-foreground transition-colors hover:text-foreground",
                atual === passo && "border-coral text-foreground",
              )}
            >
              <span aria-hidden className="text-xs">
                {indice + 1}
              </span>
              {PASSOS[passo]}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function TelaAula() {
  const { aula } = Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const situacaoRef = useRef<HTMLParagraphElement>(null);
  const aulaAtual = useRef(aula.id);
  aulaAtual.current = aula.id;
  const { estado, atualizar } = useConclusaoAula(aula.id);

  const aoEmitir = (emitidos: readonly Certificado[]) => {
    if (emitidos.length > 0)
      atualizar(aula.id, (atual) => ({ ...atual, certificados: emitidos }));
  };

  const concluirTexto = async () => {
    atualizar(aula.id, (atual) => ({ ...atual, concluindo: true, erro: null }));
    let resultado;
    try {
      resultado = await chamar(
        cliente.progresso.concluirAulaTexto({ aulaId: aula.id }),
      );
    } catch (causa) {
      atualizar(aula.id, (atual) => ({
        ...atual,
        concluindo: false,
        erro: new Error(
          "Não conseguimos confirmar a conclusão da aula. Confira seu progresso antes de tentar novamente.",
          { cause: causa },
        ),
      }));
      return;
    }
    if (!resultado.ok) {
      atualizar(aula.id, (atual) => ({
        ...atual,
        concluindo: false,
        erro: new Error(
          `Não conseguimos concluir a aula: ${resultado.mensagem}`,
          {
            cause: resultado,
          },
        ),
      }));
      return;
    }
    atualizar(aula.id, (atual) => ({
      ...atual,
      confirmada: true,
    }));
    aoEmitir(resultado.valor.certificadosEmitidos);
    try {
      await router.invalidate();
    } catch (causa) {
      atualizar(aula.id, (atual) => ({
        ...atual,
        concluindo: false,
        erro: new Error(
          "A aula foi concluída, mas não conseguimos atualizar os dados.",
          { cause: causa },
        ),
      }));
      return;
    }
    atualizar(aula.id, (atual) => ({ ...atual, concluindo: false }));
    if (aulaAtual.current === aula.id) situacaoRef.current?.focus();
  };

  return (
    <ConteudoAula
      key={aula.id}
      estado={estado}
      situacaoRef={situacaoRef}
      concluirTexto={concluirTexto}
      aoEmitir={aoEmitir}
    />
  );
}

function ConteudoAula({
  estado: { concluindo, confirmada, erro, certificados },
  situacaoRef,
  concluirTexto,
  aoEmitir,
}: {
  estado: EstadoConclusao;
  situacaoRef: RefObject<HTMLParagraphElement | null>;
  concluirTexto: () => Promise<void>;
  aoEmitir: (emitidos: readonly Certificado[]) => void;
}) {
  const {
    aula,
    curso,
    modulo,
    anterior,
    proxima,
    progresso,
    reflexoes,
    detalhe,
    progressoCurso,
  } = Route.useLoaderData();
  const [sumarioAberto, setSumarioAberto] = useState(true);
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const pilar = curso.jornada.pilar;
  const concluida = progresso.situacao === "concluida" || confirmada;
  // A fonte citada pelo tutor chega como âncora do bloco; o bloco fica marcado.
  const alvo = useLocation({ select: (local) => local.hash });

  const grupos = agruparPorPasso(aula.blocos);

  const renderizar = (bloco: BlocoAula) => {
    switch (bloco.tipo) {
      case "texto":
        return <BlocoTexto bloco={bloco} />;
      case "video":
        return progresso.tipo === "video" ? (
          <PlayerAula
            cliente={cliente}
            aulaId={aula.id}
            titulo={aula.titulo}
            pilar={pilar}
            video={bloco}
            progresso={progresso}
            aoRegistrar={(resultado) => {
              aoEmitir(resultado.certificadosEmitidos);
              if (resultado.progresso.situacao !== progresso.situacao)
                void router.invalidate();
            }}
          />
        ) : null;
      case "imagem":
        return <BlocoImagem bloco={bloco} />;
      case "citacao":
        return <BlocoCitacao bloco={bloco} />;
      case "aplique":
        return <BlocoAplique bloco={bloco} pilar={pilar} />;
      case "reflita":
        return (
          <BlocoReflita
            bloco={bloco}
            aulaId={aula.id}
            cliente={cliente}
            reflexoes={reflexoes}
            aoEnviar={() => void router.invalidate()}
          />
        );
      case "material":
        return <BlocoMaterial bloco={bloco} />;
    }
  };

  const situacao = concluida
    ? "Aula concluída."
    : aula.tipo === "texto"
      ? "Terminou a leitura e o exercício?"
      : aula.tipo === "video"
        ? "Esta aula é concluída automaticamente quando você assistir à maior parte do vídeo."
        : "Esta aula é concluída quando a sua presença no encontro é registrada.";

  const sumario = (
    <SumarioCurso
      curso={detalhe.curso}
      progresso={progressoCurso}
      aulaAtual={aula.id}
    />
  );

  // O sumário vira coluna quando a área da aula tem largura para ele (e não
  // quando a tela tem): com o Tutor aberto ao lado, a página encolhe e o
  // sumário volta a abrir em gaveta.
  return (
    <div className="@container/aula flex flex-col gap-6 pt-4 md:pt-6">
      <nav aria-label="Você está em" className="flex flex-col gap-1">
        <Link
          to="/cursos/$cursoId"
          params={{ cursoId: curso.id }}
          className="inline-flex w-fit items-center gap-2 rounded-pilula py-1 pr-3 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          <span>
            <span className="sr-only">Voltar para </span>
            {curso.titulo}
          </span>
        </Link>
        <p className="pl-6 text-sm text-muted-foreground">
          Módulo {modulo.posicao} · {modulo.titulo}
        </p>
      </nav>

      <header className="flex max-w-3xl flex-col gap-4">
        <EtiquetaJornada
          pilar={pilar}
          nome={curso.jornada.nome}
          tema={curso.jornada.tema}
        />
        <h1 className="leitura text-titulo-2">{aula.titulo}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            {aula.tipo === "texto" ? (
              <FileText aria-hidden className="size-4" />
            ) : (
              <Video aria-hidden className="size-4" />
            )}
            {aula.tipo === "texto"
              ? "Leitura"
              : aula.tipo === "video"
                ? "Vídeo"
                : "Ao vivo"}{" "}
            · {formatarDuracao(aula.duracaoMinutos)}
          </span>
          {concluida ? (
            <Badge variant="sucesso">
              <Check aria-hidden />
              Concluída
            </Badge>
          ) : null}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="@4xl/aula:hidden">
                <ListTree aria-hidden />
                Sumário do curso
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="gap-0">
              <SheetHeader>
                <SheetTitle>Sumário do curso</SheetTitle>
                <SheetDescription>{curso.titulo}</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5">
                {sumario}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <div
        className={cn(
          "@4xl/aula:grid @4xl/aula:items-start @4xl/aula:gap-10",
          sumarioAberto
            ? "@4xl/aula:grid-cols-[16rem_minmax(0,1fr)]"
            : "@4xl/aula:grid-cols-[2.75rem_minmax(0,1fr)]",
        )}
      >
        <aside
          aria-label="Sumário do curso"
          className="sticky top-6 hidden @4xl/aula:block"
        >
          {sumarioAberto ? (
            <div className="flex max-h-[calc(100dvh-3rem)] flex-col gap-3 rounded-cartao bg-card p-3">
              <div className="flex items-center justify-between gap-2 pl-2">
                <h2 className="font-bold">Sumário do curso</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-expanded
                  aria-label="Recolher o sumário"
                  title="Recolher o sumário"
                  onClick={() => setSumarioAberto(false)}
                >
                  <PanelLeftClose aria-hidden />
                </Button>
              </div>
              <div className="min-h-0 overflow-y-auto">{sumario}</div>
            </div>
          ) : (
            <Button
              variant="outline"
              size="icon"
              aria-expanded={false}
              aria-label="Mostrar o sumário do curso"
              title="Mostrar o sumário do curso"
              onClick={() => setSumarioAberto(true)}
            >
              <PanelLeftOpen aria-hidden />
            </Button>
          )}
        </aside>
        <article className="flex max-w-3xl min-w-0 flex-col gap-10">
          <IndiceEtapas passos={grupos.map((grupo) => grupo.passo)} />

          {grupos.map((grupo, indice) => (
            <Etapa
              key={grupo.passo}
              id={grupo.passo}
              numero={indice + 1}
              titulo={PASSOS[grupo.passo]}
            >
              {grupo.blocos.map((bloco) => (
                <div
                  key={bloco.id}
                  id={bloco.id}
                  className={cn(
                    "scroll-mt-32",
                    alvo === bloco.id && "alvo-da-fonte",
                  )}
                >
                  {renderizar(bloco)}
                </div>
              ))}
            </Etapa>
          ))}

          <div role="status">
            {certificados.length > 0 ? (
              <Card className="animate-revelar flex-row items-center bg-check-16">
                <span
                  aria-hidden
                  className="grid size-12 shrink-0 place-items-center rounded-redondo bg-check"
                >
                  <Award className="size-6 text-dark" />
                </span>
                <div>
                  <p className="font-bold">
                    {certificados.some((item) => item.tipo === "jornada")
                      ? `Você concluiu o curso e a jornada ${curso.jornada.nome}.`
                      : "Você concluiu o curso."}
                  </p>
                  <p className="text-sm">
                    O certificado já está em{" "}
                    <Link
                      to="/progresso"
                      className="font-bold underline underline-offset-4"
                    >
                      Meu progresso
                    </Link>
                    .
                  </p>
                </div>
              </Card>
            ) : null}
          </div>

          <Card
            asChild
            className="md:flex-row md:items-center md:justify-between"
          >
            <footer aria-busy={concluindo}>
              <div className="flex flex-col gap-1">
                <p
                  ref={situacaoRef}
                  tabIndex={-1}
                  role="status"
                  className="inline-flex items-center gap-2 font-bold"
                >
                  {concluida ? <Check aria-hidden className="size-5" /> : null}
                  {situacao}
                </p>
                {erro === null ? null : (
                  <p
                    role="alert"
                    className="text-sm font-bold text-destructive"
                  >
                    {erro.message}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                {!concluida && aula.tipo === "texto" ? (
                  <Button
                    onClick={concluirTexto}
                    disabled={concluindo}
                    className="w-full sm:w-auto"
                  >
                    {concluindo ? (
                      <LoaderCircle aria-hidden className="animate-spin" />
                    ) : (
                      <Check aria-hidden />
                    )}
                    Marcar como concluída
                  </Button>
                ) : null}
                <Button
                  variant={concluida ? "default" : "outline"}
                  asChild
                  className="w-full sm:w-auto"
                >
                  {proxima === null ? (
                    <Link to="/cursos/$cursoId" params={{ cursoId: curso.id }}>
                      Voltar ao curso
                    </Link>
                  ) : (
                    <Link to="/aulas/$aulaId" params={{ aulaId: proxima.id }}>
                      Próxima aula
                      <ArrowRight aria-hidden />
                    </Link>
                  )}
                </Button>
              </div>
            </footer>
          </Card>

          {anterior === null ? null : (
            <nav aria-label="Aula anterior do curso">
              <Link
                to="/aulas/$aulaId"
                params={{ aulaId: anterior.id }}
                className="flex min-h-16 flex-col justify-center rounded-quadro px-4 py-3 transition-colors hover:bg-card"
              >
                <span className="text-sm text-muted-foreground">
                  Aula anterior
                </span>
                <span className="font-bold">{anterior.titulo}</span>
              </Link>
            </nav>
          )}
        </article>
      </div>
    </div>
  );
}
