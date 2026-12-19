import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Link,
  createFileRoute,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  FileText,
  LoaderCircle,
  Video,
} from "lucide-react";

import { aulaIdSchema, type Certificado } from "@mind/contrato";

import {
  BlocoAplique,
  BlocoReferencias,
  BlocoReflita,
  BlocoTexto,
} from "@/componentes/blocos";
import { EtiquetaJornada } from "@/componentes/pilar";
import { Badge } from "@/componentes/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/componentes/ui/breadcrumb";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { PlayerAula } from "@/componentes/video";
import { chamar } from "@/contrato/erros";
import { formatarDuracao } from "@/lib/formato";

export const Route = createFileRoute("/_aluno/aulas/$aulaId")({
  params: {
    parse: (params) => ({ aulaId: aulaIdSchema.parse(params.aulaId) }),
    stringify: (params) => ({ aulaId: params.aulaId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const aula = await chamar(cliente.conteudo.aula({ aulaId: params.aulaId }));
    if (!aula.ok && aula.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!aula.ok) throw new Error(aula.mensagem);
    const progresso = await cliente.progresso.daAula({ aulaId: params.aulaId });
    return { ...aula.valor, progresso };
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
      className="flex scroll-mt-24 flex-col gap-6"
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

function TelaAula() {
  const { aula, curso, modulo, anterior, proxima, progresso } =
    Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const situacaoRef = useRef<HTMLParagraphElement>(null);
  const [concluindo, setConcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [certificados, setCertificados] = useState<readonly Certificado[]>([]);
  const pilar = curso.jornada.pilar;
  const concluida = progresso.situacao === "concluida";

  // Abrir a aula registra o início (aula.iniciada); a ação é idempotente.
  useEffect(() => {
    if (progresso.situacao !== "nao_iniciada") return;
    cliente.progresso
      .iniciarAula({ aulaId: aula.id })
      .catch((causa: unknown) => {
        setErro(
          `Não conseguimos registrar o início da aula: ${causa instanceof Error ? causa.message : String(causa)}`,
        );
      });
  }, [cliente, aula.id, progresso.situacao]);

  useEffect(() => {
    setCertificados([]);
    setErro(null);
  }, [aula.id]);

  const aoEmitir = (emitidos: readonly Certificado[]) => {
    if (emitidos.length > 0) setCertificados(emitidos);
  };

  const concluirTexto = async () => {
    setConcluindo(true);
    setErro(null);
    const resultado = await chamar(
      cliente.progresso.concluirAulaTexto({ aulaId: aula.id }),
    );
    setConcluindo(false);
    if (!resultado.ok) {
      setErro(`Não conseguimos concluir a aula: ${resultado.mensagem}`);
      return;
    }
    aoEmitir(resultado.valor.certificadosEmitidos);
    await router.invalidate();
    // O botão some depois de concluir: o foco vai para a situação, que é anunciada.
    situacaoRef.current?.focus();
  };

  const textos = aula.blocos.filter((bloco) => bloco.tipo === "texto");
  const aplique = aula.blocos.filter((bloco) => bloco.tipo === "aplique");
  const reflita = aula.blocos.filter((bloco) => bloco.tipo === "reflita");
  const referencias = aula.blocos.filter(
    (bloco) => bloco.tipo === "referencias",
  );
  const etapas = [
    {
      ancora: "aprender",
      rotulo: "Aprender",
      existe: textos.length > 0 || aula.formato === "video",
    },
    { ancora: "aplicar", rotulo: "Aplicar", existe: aplique.length > 0 },
    { ancora: "refletir", rotulo: "Refletir", existe: reflita.length > 0 },
  ].filter((etapa) => etapa.existe);
  const numeroDe = (ancora: string) =>
    etapas.findIndex((etapa) => etapa.ancora === ancora) + 1;

  const situacao = concluida
    ? "Aula concluída."
    : aula.formato === "texto"
      ? "Terminou a leitura e o exercício?"
      : "Esta aula é concluída automaticamente quando você assistir à maior parte do vídeo.";

  return (
    <article className="flex flex-col gap-10 pt-4 md:pt-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/cursos/$cursoId" params={{ cursoId: curso.id }}>
                <ArrowLeft aria-hidden className="size-4" />
                {curso.titulo}
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              Módulo {modulo.posicao} · {modulo.titulo}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="flex flex-col gap-4">
        <EtiquetaJornada
          pilar={pilar}
          nome={curso.jornada.nome}
          tema={curso.jornada.tema}
        />
        <h1 className="leitura text-titulo-2">{aula.titulo}</h1>
        <p className="leitura text-corpo text-muted-foreground">
          {aula.resumo}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            {aula.formato === "video" ? (
              <Video aria-hidden className="size-4" />
            ) : (
              <FileText aria-hidden className="size-4" />
            )}
            {aula.formato === "video" ? "Vídeo" : "Leitura"} ·{" "}
            {formatarDuracao(aula.duracaoMinutos)}
          </span>
          {concluida ? (
            <Badge variant="sucesso">
              <Check aria-hidden />
              Concluída
            </Badge>
          ) : null}
        </div>
        <nav aria-label="Etapas da aula">
          <ol className="flex flex-wrap gap-2">
            {etapas.map((etapa, indice) => (
              <li key={etapa.ancora}>
                <Button variant="secondary" size="sm" asChild>
                  <a href={`#${etapa.ancora}`}>
                    <span aria-hidden className="text-muted-foreground">
                      {indice + 1}
                    </span>
                    {etapa.rotulo}
                  </a>
                </Button>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      {numeroDe("aprender") > 0 ? (
        <Etapa id="aprender" numero={numeroDe("aprender")} titulo="Aprender">
          {aula.formato === "video" && progresso.formato === "video" ? (
            <PlayerAula
              cliente={cliente}
              aulaId={aula.id}
              titulo={aula.titulo}
              pilar={pilar}
              video={aula.video}
              progresso={progresso}
              aoRegistrar={(resultado) => {
                aoEmitir(resultado.certificadosEmitidos);
                if (resultado.progresso.situacao !== progresso.situacao)
                  void router.invalidate();
              }}
            />
          ) : null}
          {textos.map((bloco, indice) => (
            <BlocoTexto key={indice} bloco={bloco} />
          ))}
        </Etapa>
      ) : null}

      {numeroDe("aplicar") > 0 ? (
        <Etapa id="aplicar" numero={numeroDe("aplicar")} titulo="Aplicar">
          {aplique.map((bloco, indice) => (
            <BlocoAplique key={indice} bloco={bloco} pilar={pilar} />
          ))}
        </Etapa>
      ) : null}

      {numeroDe("refletir") > 0 ? (
        <Etapa id="refletir" numero={numeroDe("refletir")} titulo="Refletir">
          {reflita.map((bloco, indice) => (
            <BlocoReflita key={indice} bloco={bloco} />
          ))}
        </Etapa>
      ) : null}

      {referencias.map((bloco, indice) => (
        <BlocoReferencias key={indice} bloco={bloco} />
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

      <Card asChild className="md:flex-row md:items-center md:justify-between">
        <footer>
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
              <p role="alert" className="text-sm font-bold text-destructive">
                {erro}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            {!concluida && aula.formato === "texto" ? (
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

      {anterior === null && proxima === null ? null : (
        <nav
          aria-label="Outras aulas do curso"
          className="flex flex-col gap-3 md:flex-row md:justify-between"
        >
          {anterior === null ? null : (
            <Link
              to="/aulas/$aulaId"
              params={{ aulaId: anterior.id }}
              className="flex min-h-16 flex-col justify-center rounded-quadro px-4 py-3 transition-colors hover:bg-card md:max-w-[48%]"
            >
              <span className="text-sm text-muted-foreground">
                Aula anterior
              </span>
              <span className="font-bold">{anterior.titulo}</span>
            </Link>
          )}
          {proxima === null ? null : (
            <Link
              to="/aulas/$aulaId"
              params={{ aulaId: proxima.id }}
              className="flex min-h-16 flex-col justify-center rounded-quadro px-4 py-3 transition-colors hover:bg-card md:ml-auto md:max-w-[48%] md:text-right"
            >
              <span className="text-sm text-muted-foreground">
                Próxima aula
              </span>
              <span className="font-bold">{proxima.titulo}</span>
            </Link>
          )}
        </nav>
      )}
    </article>
  );
}
