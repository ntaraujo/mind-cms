import { useState } from "react";
import {
  Link,
  createFileRoute,
  notFound,
  useNavigate,
} from "@tanstack/react-router";
import {
  Award,
  Check,
  CircleDashed,
  FileText,
  LoaderCircle,
  PlayCircle,
  Video,
} from "lucide-react";

import {
  cursoIdSchema,
  type AulaResumo,
  type CursoDetalhe,
  type ProgressoAula,
} from "@mind/contrato";
import { comEncontro, lerEncontrosDosCursos } from "@/lib/encontros";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/componentes/ui/breadcrumb";
import { LinkDoSelo } from "@/componentes/certificado";
import { EncontroLigado, MetaCurso } from "../../componentes/curso";
import {
  BarraProgresso,
  EtiquetaJornada,
  corDoPilar,
} from "../../componentes/pilar";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { chamar } from "../../contrato/erros";
import { cn } from "@/lib/utils";
import {
  formatarDataLonga,
  formatarDuracao,
  plural,
  porcentagem,
} from "../../lib/formato";
import { Card } from "@/componentes/ui/card";
import { EsqueletoCurso } from "@/componentes/esqueletos";
import { TelaErro } from "@/componentes/estados";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/_aluno/cursos/$cursoId")({
  params: {
    parse: (params) => {
      const cursoId = cursoIdSchema.safeParse(params.cursoId);
      if (!cursoId.success) throw notFound();
      return { cursoId: cursoId.data };
    },
    stringify: (params) => ({ cursoId: params.cursoId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const curso = await chamar(
      cliente.conteudo.curso({ cursoId: params.cursoId }),
    );
    if (!curso.ok && curso.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!curso.ok) return { ok: false, erro: curso.erro } as const;
    // A falha de qualquer leitura chega à tela como valor, com a causa.
    const leitura = await resultadoDe(() =>
      Promise.all([
        cliente.progresso.doCurso({ cursoId: params.cursoId }),
        cliente.progresso.meu(),
        lerEncontrosDosCursos(cliente),
      ]),
    );
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [progresso, meu, encontros] = leitura.valor;
    return {
      ok: true,
      ...curso.valor,
      curso: comEncontro(curso.valor.curso, encontros),
      progresso,
      certificados: meu.certificados,
    } as const;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined || !loaderData.ok
            ? "Curso · Trilhas"
            : `${loaderData.curso.titulo} · Trilhas`,
      },
    ],
  }),
  pendingComponent: EsqueletoCurso,
  component: TelaCurso,
});

function IconeSituacao({
  progresso,
}: {
  progresso: ProgressoAula | undefined;
}) {
  if (progresso !== undefined && progresso.situacao === "concluida") {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-redondo bg-check">
        <Check aria-hidden className="size-4 text-dark" />
        <span className="sr-only">Concluída</span>
      </span>
    );
  }
  if (progresso !== undefined && progresso.situacao === "em_andamento") {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-redondo bg-amarelo">
        <CircleDashed aria-hidden className="size-4 text-dark" />
        <span className="sr-only">Em andamento</span>
      </span>
    );
  }
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-redondo border-2 border-cinza-100">
      <span className="sr-only">Não iniciada</span>
    </span>
  );
}

/** Matricular é o primeiro passo do curso; depois a primeira aula abre. */
function BotaoMatricular({
  cursoId,
  primeiraAula,
}: {
  cursoId: CursoDetalhe["id"];
  primeiraAula: AulaResumo["id"];
}) {
  const { cliente } = Route.useRouteContext();
  const navegar = useNavigate();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const matricular = async () => {
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(cliente.progresso.matricular({ cursoId }));
    if (!resultado.ok) {
      setEnviando(false);
      setErro(`Não conseguimos matricular: ${resultado.mensagem}`);
      return;
    }
    await navegar({ to: "/aulas/$aulaId", params: { aulaId: primeiraAula } });
  };
  return (
    <>
      <Button onClick={() => void matricular()} disabled={enviando}>
        {enviando ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : (
          <PlayCircle aria-hidden />
        )}
        Matricular e começar
      </Button>
      <p
        role="alert"
        className="text-sm font-bold text-destructive empty:hidden"
      >
        {erro}
      </p>
    </>
  );
}

function TelaCurso() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  const { curso, jornada, progresso, certificados } = dados;
  const porAula = new Map(progresso.aulas.map((aula) => [aula.aulaId, aula]));
  const aulas = curso.modulos.flatMap((modulo) => modulo.aulas);
  const primeira = aulas[0];
  const proxima = aulas.find(
    (aula) => porAula.get(aula.id)?.situacao !== "concluida",
  );
  const concluido = progresso.aulasConcluidas === progresso.totalAulas;
  const iniciado = progresso.ultimaAtividadeEm !== null;
  const certificado = certificados.find(
    (item) => item.tipo === "curso" && item.cursoId === curso.id,
  );
  const cor = corDoPilar[jornada.pilar];

  return (
    <div className="flex flex-col gap-10 pt-4 md:pt-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link
                to="/jornadas/$jornadaId"
                params={{ jornadaId: jornada.id }}
              >
                Jornada {jornada.nome}
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{curso.titulo}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex flex-col gap-4">
          <EtiquetaJornada
            pilar={jornada.pilar}
            nome={jornada.nome}
            tema={jornada.tema}
            className="w-fit"
          />
          <h1 className="text-titulo-2 md:text-titulo-1">{curso.titulo}</h1>
          <p className="leitura text-corpo text-muted-foreground">
            {curso.descricao}
          </p>
          <MetaCurso curso={curso} />
          {curso.encontro === null ? null : (
            <EncontroLigado encontro={curso.encontro} />
          )}
        </div>
        <Card asChild className="gap-4 p-6">
          <aside>
            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold">
                {concluido
                  ? "Curso concluído"
                  : `${progresso.aulasConcluidas} de ${plural(progresso.totalAulas, "aula", "aulas")}`}
              </p>
              <BarraProgresso
                fracao={progresso.aulasConcluidas / progresso.totalAulas}
                pilar={jornada.pilar}
                rotulo={`Progresso em ${curso.titulo}`}
              />
            </div>
            {progresso.matricula === null && primeira !== undefined ? (
              <BotaoMatricular cursoId={curso.id} primeiraAula={primeira.id} />
            ) : proxima === undefined ? (
              primeira === undefined ? null : (
                <Link
                  to="/aulas/$aulaId"
                  params={{ aulaId: primeira.id }}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Rever desde o início
                </Link>
              )
            ) : (
              <Link
                to="/aulas/$aulaId"
                params={{ aulaId: proxima.id }}
                className={buttonVariants()}
              >
                <PlayCircle aria-hidden />
                {iniciado ? "Continuar" : "Começar o curso"}
              </Link>
            )}
            {proxima === undefined ? null : (
              <p className="text-sm text-muted-foreground">
                {iniciado ? "Próxima aula: " : "Primeira aula: "}
                <span className="font-bold text-dark">{proxima.titulo}</span>
              </p>
            )}
          </aside>
        </Card>
      </header>

      <section
        aria-labelledby="titulo-objetivos"
        className="flex flex-col gap-4"
      >
        <h2 id="titulo-objetivos" className="text-titulo-3 md:text-titulo-2">
          O que você leva deste curso
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {curso.objetivos.map((objetivo) => (
            <li
              key={objetivo}
              className={cn(
                "flex gap-3 rounded-quadro p-5 font-bold",
                cor.tom8,
              )}
            >
              <Check aria-hidden className="mt-0.5 size-5 shrink-0" />
              {objetivo}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="titulo-modulos" className="flex flex-col gap-4">
        <h2 id="titulo-modulos" className="text-titulo-3 md:text-titulo-2">
          {plural(curso.modulos.length, "módulo", "módulos")}
        </h2>
        <ol className="flex flex-col gap-4">
          {curso.modulos.map((modulo, indice) => {
            const feitas = modulo.aulas.filter(
              (aula) => porAula.get(aula.id)?.situacao === "concluida",
            ).length;
            return (
              <Card asChild key={modulo.id} className="p-5 md:p-6">
                <li>
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-titulo-3">
                      <span className="mr-2 text-muted-foreground">
                        {String(indice + 1).padStart(2, "0")}
                      </span>
                      {modulo.titulo}
                    </h3>
                    <span className="text-sm font-bold text-muted-foreground">
                      {feitas} de {plural(modulo.aulas.length, "aula", "aulas")}
                    </span>
                  </div>
                  <ul className="flex flex-col">
                    {modulo.aulas.map((aula) => {
                      const situacao = porAula.get(aula.id);
                      return (
                        <li
                          key={aula.id}
                          className="border-t border-cinza-100 first:border-t-0"
                        >
                          <Link
                            to="/aulas/$aulaId"
                            params={{ aulaId: aula.id }}
                            className="-mx-3 flex min-h-16 items-center gap-4 rounded-quadro px-3 py-3 transition-colors hover:bg-cinza-50"
                          >
                            <IconeSituacao progresso={situacao} />
                            <span className="min-w-0 flex-1 font-bold">
                              {aula.titulo}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
                              {aula.tipo !== "texto" ? (
                                <Video aria-hidden className="size-4" />
                              ) : (
                                <FileText aria-hidden className="size-4" />
                              )}
                              <span className="sr-only">
                                {aula.tipo !== "texto" ? "Vídeo" : "Texto"},
                              </span>
                              {situacao !== undefined &&
                              situacao.tipo === "video" &&
                              situacao.situacao === "em_andamento"
                                ? porcentagem(situacao.fracaoAssistida)
                                : formatarDuracao(aula.duracaoMinutos)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              </Card>
            );
          })}
        </ol>
      </section>

      <Card
        asChild
        className="gap-4 p-6 md:flex-row md:items-center md:gap-6 md:p-8"
      >
        <section>
          <span
            aria-hidden
            className={cn(
              "grid size-14 shrink-0 place-items-center rounded-redondo",
              certificado === undefined ? "bg-cinza-50" : cor.preenchimento,
            )}
          >
            <Award
              className={cn(
                "size-7",
                certificado === undefined
                  ? "text-muted-foreground"
                  : cor.textoSobrePreenchimento,
              )}
            />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-titulo-3">Certificado do curso</h2>
            <p className="text-muted-foreground">
              {certificado === undefined
                ? progresso.totalAulas === 1
                  ? "Conclua a aula para receber o certificado com selo digital."
                  : `Conclua as ${progresso.totalAulas} aulas para receber o certificado com selo digital.`
                : `Emitido em ${formatarDataLonga(certificado.emitidoEm)}. Selo ${certificado.codigoSelo}.`}
            </p>
            {certificado === undefined ? null : (
              <LinkDoSelo codigoSelo={certificado.codigoSelo} />
            )}
          </div>
        </section>
      </Card>
    </div>
  );
}
