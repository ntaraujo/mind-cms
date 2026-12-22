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
  Video,
} from "lucide-react";

import {
  aulaIdSchema,
  type BlocoAula,
  type Certificado,
  type TrechoAssistido,
} from "@mind/contrato";

import { TAMANHO_PAGINA } from "@/lib/paginacao";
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
} from "@/componentes/conclusao-aula";
import { EtiquetaJornada } from "@/componentes/pilar";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { FaixaSumario, SumarioCurso } from "@/componentes/sumario-curso";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/componentes/ui/sheet";
import { PlayerAula, type FalhaAvancoVideo } from "@/componentes/video";
import { chamar } from "@/contrato/erros";
import { motivoDe, resultadoDe } from "@/lib/operacao-tela";
import { formatarDuracao } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";
import { cn } from "@/lib/utils";
import { EsqueletoAula } from "@/componentes/esqueletos";
import { TelaErro } from "@/componentes/estados";

export const Route = createFileRoute("/_aluno/aulas/$aulaId")({
  params: {
    parse: (params) => {
      const aulaId = aulaIdSchema.safeParse(params.aulaId);
      if (!aulaId.success) throw notFound();
      return { aulaId: aulaId.data };
    },
    stringify: (params) => ({ aulaId: params.aulaId }),
  },
  loader: async ({
    context: { cliente, filaProgressoVideo, acesso },
    params,
  }) => {
    // Sem a sessão, o layout do aluno mostra a falha no lugar desta tela.
    if (!acesso.ok) return { ok: false, erro: acesso.erro } as const;
    const { sessao } = acesso;
    const aula = await chamar(cliente.conteudo.aula({ aulaId: params.aulaId }));
    if (!aula.ok && aula.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!aula.ok) return { ok: false, erro: aula.erro } as const;
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        filaProgressoVideo.ler(
          cliente,
          { usuarioId: sessao.usuarioId, empresaId: sessao.empresaId },
          params.aulaId,
        ),
        // As reflexões desta aula, das mais recentes; são poucas por aula.
        cliente.progresso.minhasReflexoes({
          aulaId: params.aulaId,
          limite: TAMANHO_PAGINA,
          cursor: null,
        }),
        cliente.conteudo.curso({ cursoId: aula.valor.curso.id }),
        cliente.progresso.doCurso({ cursoId: aula.valor.curso.id }),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [progresso, reflexoes, detalhe, progressoCurso] = leitura.valor;
    return {
      ok: true,
      ...aula.valor,
      sessao,
      progresso,
      detalhe,
      progressoCurso,
      reflexoes: reflexoes.itens,
    } as const;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined || !loaderData.ok
            ? "Aula · Trilhas"
            : `${loaderData.aula.titulo} · Trilhas`,
      },
    ],
  }),
  pendingComponent: EsqueletoAula,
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

/** Altura do que fica fixo acima da linha (cabeçalho do celular e a própria linha). */
const TOPO_FIXO = 120;
/** Folga para contar como fim da página mesmo com arredondamento de pixels. */
const FOLGA_FIM = 8;

interface EtapaLida {
  readonly passo: Passo;
  /** Quanto da etapa já passou pela linha de leitura, de 0 a 1. */
  readonly fracao: number;
  /** A etapa onde a pessoa está: a primeira, enquanto nenhuma chegou à linha. */
  readonly atual: boolean;
}

/** Antes da primeira medida: nada lido, e a primeira etapa é a atual. */
const leituraInicial = (passos: readonly Passo[]): readonly EtapaLida[] =>
  passos.map((passo, indice) => ({ passo, fracao: 0, atual: indice === 0 }));

/**
 * Quanto de cada etapa já passou pela linha de leitura (o meio da área
 * visível abaixo do topo fixo). No fim da página, tudo conta como lido: a
 * última etapa pode ser curta e nunca chegar ao meio da tela.
 */
const medirLeitura = (passos: readonly Passo[]): readonly EtapaLida[] => {
  const altura = window.innerHeight;
  const linha = TOPO_FIXO + (altura - TOPO_FIXO) / 2;
  const noFim =
    window.scrollY + altura >=
    document.documentElement.scrollHeight - FOLGA_FIM;
  // A leitura começa na primeira etapa: ela conta como alcançada mesmo
  // antes de chegar à linha. Uma etapa que ainda não está na página não
  // passou pela linha.
  const medidas = passos.map((passo, indice) => {
    const secao = document.getElementById(passo);
    if (secao === null) return { passo, fracao: 0, alcancada: indice === 0 };
    const { top, height } = secao.getBoundingClientRect();
    return {
      passo,
      fracao: noFim
        ? 1
        : height === 0
          ? 0
          : Math.min(1, Math.max(0, (linha - top) / height)),
      alcancada: indice === 0 || noFim || top <= linha,
    };
  });
  const indiceAtual = medidas.findLastIndex((medida) => medida.alcancada);
  return medidas.map(({ passo, fracao }, indice) => ({
    passo,
    fracao,
    atual: indice === indiceAtual,
  }));
};

/**
 * A linha de progresso das etapas, fixa no topo enquanto a aula rola: cada
 * etapa enche conforme a pessoa passa por ela, e a atual fica em destaque.
 * A medida acompanha a rolagem e o tamanho da janela, uma vez por quadro;
 * clicar leva à etapa.
 */
function LinhaEtapas({ passos }: { passos: readonly Passo[] }) {
  const [leitura, setLeitura] = useState(() => leituraInicial(passos));
  const chave = passos.join(",");
  useEffect(() => {
    let quadro: number | null = null;
    const agendar = () => {
      if (quadro !== null) return;
      quadro = requestAnimationFrame(() => {
        quadro = null;
        setLeitura(medirLeitura(passos));
      });
    };
    agendar();
    window.addEventListener("scroll", agendar, { passive: true });
    window.addEventListener("resize", agendar);
    return () => {
      window.removeEventListener("scroll", agendar);
      window.removeEventListener("resize", agendar);
      if (quadro !== null) cancelAnimationFrame(quadro);
    };
    // A lista muda só quando a aula muda; `chave` a representa.
  }, [chave]);

  return (
    <nav
      aria-label="Etapas da aula"
      className="sticky top-[72px] z-20 -mx-2 -my-4 bg-background/95 px-2 py-3 backdrop-blur md:top-0"
    >
      <ol
        className="grid gap-3"
        style={{
          gridTemplateColumns: `repeat(${passos.length}, minmax(0, 1fr))`,
        }}
      >
        {leitura.map(({ passo, fracao, atual: ehAtual }, indice) => {
          return (
            <li key={passo}>
              <a
                href={`#${passo}`}
                aria-current={ehAtual ? "step" : undefined}
                className={cn(
                  "flex flex-col gap-2 rounded-quadro py-1 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground",
                  ehAtual && "text-foreground",
                )}
              >
                <span className="truncate">
                  <span aria-hidden>{indice + 1}. </span>
                  {PASSOS[passo]}
                  {fracao >= 1 ? (
                    <span className="sr-only"> (lida)</span>
                  ) : null}
                </span>
                <span
                  aria-hidden
                  className="h-1 overflow-hidden rounded-pilula bg-muted"
                >
                  <span
                    style={{ width: `${fracao * 100}%` }}
                    className={cn(
                      "block h-full rounded-pilula transition-[width] duration-200 ease-mind",
                      ehAtual ? "bg-coral" : "bg-foreground",
                    )}
                  />
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** A conclusão que acabou de acontecer: o círculo surge e o visto se desenha. */
function CheckDesenhado() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      className="size-8 shrink-0 animate-surgir"
    >
      <circle cx="16" cy="16" r="16" className="fill-dark" />
      <path
        d="M9.5 16.5l4.5 4.5 8.5-9"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        className="animate-desenhar-check stroke-light [stroke-dasharray:1]"
      />
    </svg>
  );
}

type DadosAula = Extract<(typeof Route)["types"]["loaderData"], { ok: true }>;

function TelaAula() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <AulaCarregada dados={dados} />;
}

function AulaCarregada({ dados }: { dados: DadosAula }) {
  const { aula, sessao } = dados;
  const { cliente, conclusoesAula } = Route.useRouteContext();
  const situacaoRef = useRef<HTMLParagraphElement>(null);
  const aulaAtual = useRef(aula.id);
  aulaAtual.current = aula.id;
  const { estadoDe, atualizar } = useConclusaoAula(conclusoesAula, {
    usuarioId: sessao.usuarioId,
    empresaId: sessao.empresaId,
  });

  const aoEmitir = (emitidos: readonly Certificado[]) => {
    if (emitidos.length > 0)
      atualizar(aula.id, (atual) => ({ ...atual, certificados: emitidos }));
  };

  const concluirTexto = async () => {
    atualizar(aula.id, (atual) => ({ ...atual, concluindo: true, erro: null }));
    const falhar = (erro: Error) =>
      atualizar(aula.id, (atual) => ({ ...atual, concluindo: false, erro }));
    const resultado = await chamar(
      comPrazo(120_000, "Prazo esgotado ao concluir a aula", (signal) =>
        cliente.progresso.concluirAulaTexto({ aulaId: aula.id }, { signal }),
      ),
    );
    // Fora dos códigos de negócio (a rede, o servidor), não se sabe se a
    // conclusão foi gravada: a tela pede para conferir antes de repetir.
    if (!resultado.ok && resultado.codigo === "OUTRA_FALHA") {
      falhar(
        new Error(
          `Não conseguimos confirmar a conclusão da aula (${resultado.mensagem}). Confira seu progresso antes de tentar novamente.`,
          { cause: resultado.erro },
        ),
      );
      return;
    }
    if (!resultado.ok) {
      falhar(
        new Error(`Não conseguimos concluir a aula: ${resultado.mensagem}`, {
          cause: resultado,
        }),
      );
      return;
    }
    const emitidos = resultado.valor.certificadosEmitidos;
    atualizar(aula.id, (atual) => ({
      ...atual,
      confirmada: true,
      concluindo: false,
      certificados: emitidos.length > 0 ? emitidos : atual.certificados,
    }));
    if (aulaAtual.current === aula.id) situacaoRef.current?.focus();
  };

  return (
    <ConteudoAula
      key={aula.id}
      dados={dados}
      estadoDe={estadoDe}
      situacaoRef={situacaoRef}
      concluirTexto={concluirTexto}
      aoEmitir={aoEmitir}
      aoFalharAvanco={(falha) =>
        atualizar(aula.id, (atual) => ({
          ...atual,
          falhasAvanco: [...atual.falhasAvanco, falha],
        }))
      }
      aoProjetar={(projecao) =>
        atualizar(aula.id, (atual) => {
          const anterior = atual.projecoes.get(projecao.origem);
          if (anterior !== undefined && anterior.sequencia > projecao.sequencia)
            return atual;
          const projecoes = new Map(atual.projecoes);
          projecoes.set(projecao.origem, projecao);
          return { ...atual, projecoes };
        })
      }
    />
  );
}

function ConteudoAula({
  dados,
  estadoDe,
  situacaoRef,
  concluirTexto,
  aoEmitir,
  aoFalharAvanco,
  aoProjetar,
}: {
  dados: DadosAula;
  estadoDe: ReturnType<typeof useConclusaoAula>["estadoDe"];
  situacaoRef: RefObject<HTMLParagraphElement | null>;
  concluirTexto: () => Promise<void>;
  aoEmitir: (emitidos: readonly Certificado[]) => void;
  aoFalharAvanco: (falha: FalhaAvancoVideo) => void;
  aoProjetar: (
    projecao: NonNullable<ReturnType<EstadoConclusao["projecoes"]["get"]>>,
  ) => void;
}) {
  const {
    aula,
    curso,
    modulo,
    anterior,
    proxima,
    progresso: progressoLoader,
    reflexoes,
    detalhe,
    progressoCurso,
    sessao,
  } = dados;
  const { cliente, filaProgressoVideo } = Route.useRouteContext();
  const {
    concluindo,
    confirmada,
    erro,
    certificados,
    falhasAvanco,
    projecoes,
  } = estadoDe(aula.id);
  const router = useRouter();
  const projecao = projecoes.get(progressoLoader.origem);
  const progresso =
    projecao !== undefined && projecao.sequencia > progressoLoader.sequencia
      ? projecao.progresso
      : progressoLoader.progresso;
  const enfileirarVideo = (
    dados: Omit<FalhaAvancoVideo, "mensagem">,
    trechosPreparados: Promise<readonly TrechoAssistido[]>,
  ) => {
    const { posicaoSegundos } = dados;
    const registro = chamar(
      filaProgressoVideo.registrar(
        cliente,
        { usuarioId: sessao.usuarioId, empresaId: sessao.empresaId },
        aula.id,
        posicaoSegundos,
        trechosPreparados,
      ),
    );
    const falhar = async (mensagem: string) => {
      aoFalharAvanco({ ...dados, trechos: await trechosPreparados, mensagem });
      return false;
    };
    const tratar = async (
      chamada: Awaited<
        ReturnType<typeof resultadoDe<Awaited<typeof registro>>>
      >,
    ) => {
      if (!chamada.ok) return falhar(motivoDe(chamada.falha));
      const resposta = chamada.valor;
      if (!resposta.ok) return falhar(resposta.mensagem);
      const { resultado, origem, sequencia } = resposta.valor;
      aoProjetar({ progresso: resultado.progresso, origem, sequencia });
      aoEmitir(resultado.certificadosEmitidos);
      return true;
    };
    return resultadoDe(() => registro).then(tratar);
  };
  const [falhasMidia, setFalhasMidia] = useState<readonly string[]>([]);
  const pilar = curso.jornada.pilar;
  const concluida = progresso.situacao === "concluida" || confirmada;
  const aulasConcluidas = new Set(
    progressoCurso.aulas
      .filter((aula) => aula.situacao === "concluida")
      .map((aula) => aula.aulaId),
  );
  if (concluida) aulasConcluidas.add(aula.id);
  for (const modulo of detalhe.curso.modulos) {
    for (const { id } of modulo.aulas) {
      if (id === aula.id) continue;
      const estado = estadoDe(id);
      const video = estado.projecoes.get(progressoLoader.origem);
      if (estado.confirmada || video?.progresso.situacao === "concluida")
        aulasConcluidas.add(id);
    }
  }
  // A tela é montada de novo a cada aula: guardar como ela abriu diz se a
  // conclusão aconteceu agora, para a comemoração aparecer uma vez só.
  const concluidaAoAbrir = useRef(concluida);
  const recemConcluida = concluida && !concluidaAoAbrir.current;
  // A fonte citada pelo tutor chega como âncora do bloco; o bloco fica marcado.
  const alvo = useLocation({ select: (local) => local.hash });

  const grupos = agruparPorPasso(aula.blocos);

  const renderizar = (bloco: BlocoAula) => {
    switch (bloco.tipo) {
      case "texto":
        return <BlocoTexto bloco={bloco} />;
      case "video": {
        const leituraVideo = bloco.url;
        const leituraLegenda = bloco.legendasUrl;
        return progresso.tipo === "video" ? (
          <PlayerAula
            key={JSON.stringify([
              sessao.empresaId,
              sessao.usuarioId,
              aula.id,
              bloco.id,
            ])}
            titulo={aula.titulo}
            pilar={pilar}
            video={bloco}
            ultimoVideo={
              aula.blocos.findLast((item) => item.tipo === "video")?.id ===
              bloco.id
            }
            deslocamentoSegundos={aula.blocos
              .slice(
                0,
                aula.blocos.findIndex((item) => item.id === bloco.id),
              )
              .reduce(
                (total, item) =>
                  item.tipo === "video" ? total + item.duracaoSegundos : total,
                0,
              )}
            progresso={progresso}
            falhasAvanco={falhasAvanco.filter(
              (falha) => falha.blocoId === bloco.id,
            )}
            enfileirar={enfileirarVideo}
          />
        ) : (
          <figure className="flex flex-col gap-3">
            {leituraVideo.situacao === "disponivel" ? (
              <video
                controls
                preload="metadata"
                playsInline
                aria-label={`Vídeo da aula: ${aula.titulo}`}
                className="aspect-video w-full rounded-cartao bg-dark"
                src={leituraVideo.url}
                onError={() =>
                  setFalhasMidia((atuais) => [...atuais, leituraVideo.url])
                }
              >
                {leituraLegenda.situacao === "disponivel" ? (
                  <track
                    kind="captions"
                    srcLang="pt-BR"
                    label="Português"
                    src={leituraLegenda.url}
                    onError={() =>
                      setFalhasMidia((atuais) => [
                        ...atuais,
                        leituraLegenda.url,
                      ])
                    }
                  />
                ) : null}
              </video>
            ) : (
              <p role="alert">
                Falha ao emitir o vídeo: {leituraVideo.codigo}.
              </p>
            )}
            {leituraVideo.situacao === "disponivel" &&
            falhasMidia.includes(leituraVideo.url) ? (
              <p role="alert">Não foi possível carregar o vídeo.</p>
            ) : null}
            {leituraLegenda.situacao === "falhou" ? (
              <p role="alert">
                Falha ao emitir a legenda: {leituraLegenda.codigo}.
              </p>
            ) : falhasMidia.includes(leituraLegenda.url) ? (
              <p role="alert">Não foi possível carregar a legenda.</p>
            ) : null}
          </figure>
        );
      }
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
      aulasConcluidas={aulasConcluidas}
      aulaAtual={aula.id}
    />
  );

  // O sumário segue a largura da área da aula (e não a da tela), como o menu
  // lateral: aberto quando cabe; mais estreito (Tutor aberto ao lado, tela
  // menor), vira uma faixa de barrinhas que abre por cima ao passar o mouse
  // ou chegar pelo teclado; bem estreito, vira gaveta.
  return (
    <div className="@container/aula pt-4 md:pt-6">
      {/* A linha inteira volta ao curso: no celular o nome do curso encurta e
          o módulo ocupa quase tudo, então um toque no módulo também precisa
          funcionar. No celular, o sumário mora num botão nesta mesma linha. */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <nav aria-label="Você está em" className="min-w-0">
          <Link
            to="/cursos/$cursoId"
            params={{ cursoId: curso.id }}
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-pilula pr-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 truncate">
              <span className="sr-only">Voltar para </span>
              <span className="font-bold">{curso.titulo}</span>
              <span aria-hidden> / </span>
              <span className="sr-only">, </span>
              Módulo {modulo.posicao} · {modulo.titulo}
            </span>
          </Link>
        </nav>
        <Sheet>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 @2xl/aula:hidden"
            >
              <ListTree aria-hidden />
              Sumário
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
      <div className="@2xl/aula:grid @2xl/aula:grid-cols-[2.75rem_minmax(0,1fr)] @2xl/aula:items-start @2xl/aula:gap-6 @[52rem]/aula:grid-cols-[minmax(0,1fr)_15rem] @[52rem]/aula:gap-10">
        {/* Recolhido, o sumário fica no meio da altura da tela, como os
            índices em barrinhas: a coluna acompanha a aula inteira e, dentro
            dela, uma caixa da altura da tela fica presa no topo e centraliza
            a faixa. (`fixed` não serve: a área da aula é um container e
            prende o que é fixo a ela, não à tela.) Com espaço, o sumário
            fica aberto numa coluna à direita da aula, preso no topo, sem
            cobrir o texto. */}
        <aside className="hidden self-stretch @2xl/aula:block @[52rem]/aula:order-last">
          <div className="group/sumario sticky top-0 z-30 flex h-dvh items-center @[52rem]/aula:top-6 @[52rem]/aula:h-auto @[52rem]/aula:items-start">
            <FaixaSumario
              curso={detalhe.curso}
              aulasConcluidas={aulasConcluidas}
              aulaAtual={aula.id}
            />
            <div className="pointer-events-none absolute top-1/2 left-0 flex max-h-[80dvh] w-72 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-cartao bg-card p-3 opacity-0 shadow-flutuante transition-opacity duration-200 ease-mind group-hover/sumario:pointer-events-auto group-hover/sumario:opacity-100 group-has-[:focus-visible]/sumario:pointer-events-auto group-has-[:focus-visible]/sumario:opacity-100 @[52rem]/aula:pointer-events-auto @[52rem]/aula:static @[52rem]/aula:max-h-[calc(100dvh-3rem)] @[52rem]/aula:w-full @[52rem]/aula:translate-y-0 @[52rem]/aula:opacity-100 @[52rem]/aula:shadow-none">
              <h2 className="px-2 pt-1 font-bold">Sumário do curso</h2>
              {sumario}
            </div>
          </div>
        </aside>
        <article className="flex max-w-3xl min-w-0 flex-col gap-8 md:gap-10">
          <div className="flex flex-col gap-5">
            <header className="flex flex-col gap-4">
              <EtiquetaJornada
                pilar={pilar}
                nome={curso.jornada.nome}
                tema={curso.jornada.tema}
              />
              <h1 className="text-titulo-2 text-balance md:text-titulo-1">
                {aula.titulo}
              </h1>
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
              </div>
            </header>
          </div>

          <LinhaEtapas passos={grupos.map((grupo) => grupo.passo)} />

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
            className={cn(
              "transition-colors duration-500 md:flex-row md:items-center md:justify-between",
              recemConcluida && "bg-check-16",
            )}
          >
            <footer aria-busy={concluindo}>
              <div className="flex flex-col gap-1">
                <p
                  ref={situacaoRef}
                  tabIndex={-1}
                  role="status"
                  className="inline-flex items-center gap-2 font-bold"
                >
                  {recemConcluida ? (
                    <CheckDesenhado />
                  ) : concluida ? (
                    <Check aria-hidden className="size-5" />
                  ) : null}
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
              <div className="flex flex-wrap gap-2">
                {!concluida && aula.tipo === "texto" ? (
                  <Button
                    onClick={concluirTexto}
                    disabled={concluindo}
                    className="max-sm:flex-1"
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
                  className="max-sm:flex-1"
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
