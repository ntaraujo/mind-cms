import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/componentes/ui/breadcrumb";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { Award, Check } from "lucide-react";

import { jornadaIdSchema } from "@mind/contrato";
import { jornadaComEncontros, lerEncontrosDosCursos } from "@/lib/encontros";

import {
  EncontroLigado,
  MetaCurso,
  rotuloAvanco,
} from "../../componentes/curso";
import { BarraProgresso, corDoPilar } from "../../componentes/pilar";
import { buttonVariants } from "@/componentes/ui/button";
import { chamar } from "../../contrato/erros";
import { avancoDoCurso } from "../../lib/catalogo";
import { cn } from "@/lib/utils";
import { formatarDataLonga, plural } from "../../lib/formato";
import { Card } from "@/componentes/ui/card";
import { EsqueletoCurso } from "@/componentes/esqueletos";
import { TelaErro } from "@/componentes/estados";
import { resultadoDe } from "@/lib/operacao-tela";

export const Route = createFileRoute("/_aluno/jornadas/$jornadaId")({
  params: {
    parse: (params) => {
      const jornadaId = jornadaIdSchema.safeParse(params.jornadaId);
      if (!jornadaId.success) throw notFound();
      return { jornadaId: jornadaId.data };
    },
    stringify: (params) => ({ jornadaId: params.jornadaId }),
  },
  loader: async ({ context: { cliente }, params }) => {
    const [jornada, complementos] = await Promise.all([
      chamar(cliente.conteudo.jornada({ jornadaId: params.jornadaId })),
      resultadoDe(() =>
        Promise.all([cliente.progresso.meu(), lerEncontrosDosCursos(cliente)]),
      ),
    ]);
    if (!jornada.ok && jornada.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!jornada.ok) return { ok: false, erro: jornada.erro } as const;
    // A falha das outras leituras chega à tela como valor, com a causa.
    if (!complementos.ok)
      return { ok: false, erro: complementos.falha } as const;
    const [progresso, encontros] = complementos.valor;
    return {
      ok: true,
      ...jornadaComEncontros(jornada.valor, encontros),
      progresso,
    } as const;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined || !loaderData.ok
            ? "Jornada · Trilhas"
            : `${loaderData.jornada.nome} · ${loaderData.jornada.tema} · Trilhas`,
      },
    ],
  }),
  pendingComponent: EsqueletoCurso,
  component: TelaJornada,
});

function TelaJornada() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  const { jornada, cursos, progresso } = dados;
  const cor = corDoPilar[jornada.pilar];
  const concluidas = cursos.reduce((soma, curso) => {
    const item = avancoDoCurso(progresso, curso.id);
    return item === null ? soma : soma + item.concluidas;
  }, 0);
  const total = cursos.reduce((soma, curso) => soma + curso.totalAulas, 0);
  const certificado = progresso.certificados.find(
    (item) => item.tipo === "jornada" && item.jornadaId === jornada.id,
  );
  const cursosConcluidos = cursos.filter((curso) => {
    const item = avancoDoCurso(progresso, curso.id);
    return item !== null && item.concluidas === item.total;
  }).length;

  return (
    <div className="flex flex-col gap-10 pt-4 md:pt-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/catalogo">Catálogo</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {jornada.nome} · {jornada.tema}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header
        className={cn(
          "flex flex-col gap-6 rounded-cartao p-6 md:p-10",
          cor.tom16,
        )}
      >
        <div className="flex flex-col gap-3">
          <p className="rotulo">Jornada</p>
          <h1 className="text-titulo-2 md:text-titulo-1">
            {jornada.nome} · {jornada.tema}
          </h1>
          <p className="leitura text-corpo">{jornada.descricao}</p>
        </div>
        <div className="flex max-w-xl flex-col gap-2">
          <BarraProgresso
            fracao={total === 0 ? 0 : concluidas / total}
            pilar={jornada.pilar}
            rotulo={`Progresso na jornada ${jornada.nome}`}
            className="bg-card"
          />
          <p className="text-sm font-bold">
            {concluidas} de {plural(total, "aula", "aulas")} ·{" "}
            {cursosConcluidos} de{" "}
            {plural(cursos.length, "curso concluído", "cursos concluídos")}
          </p>
        </div>
      </header>

      <section aria-labelledby="titulo-cursos" className="flex flex-col gap-4">
        <h2 id="titulo-cursos" className="text-titulo-3 md:text-titulo-2">
          Cursos, na ordem sugerida
        </h2>
        <ol className="flex flex-col gap-3">
          {cursos.map((curso, indice) => {
            const item = avancoDoCurso(progresso, curso.id);
            const concluido = item !== null && item.concluidas === item.total;
            const iniciado = item !== null && item.concluidas > 0;
            return (
              <Card
                asChild
                key={curso.id}
                className="gap-4 p-5 md:flex-row md:items-center md:gap-6 md:p-6"
              >
                <li>
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-12 shrink-0 place-items-center rounded-redondo text-lg font-black",
                      concluido ? "bg-check text-dark" : cor.tom16,
                    )}
                  >
                    {concluido ? <Check className="size-6" /> : indice + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <h3 className="text-titulo-3">{curso.titulo}</h3>
                    <p className="text-muted-foreground">{curso.subtitulo}</p>
                    <MetaCurso curso={curso} />
                    {curso.encontro === null ? null : (
                      <EncontroLigado encontro={curso.encontro} />
                    )}
                    <div className="flex max-w-md items-center gap-3">
                      <BarraProgresso
                        fracao={
                          item === null ? 0 : item.concluidas / item.total
                        }
                        pilar={jornada.pilar}
                        rotulo={`Progresso em ${curso.titulo}`}
                      />
                      <span className="shrink-0 text-sm font-bold">
                        {rotuloAvanco(item)}
                      </span>
                    </div>
                  </div>
                  <Link
                    to="/cursos/$cursoId"
                    params={{ cursoId: curso.id }}
                    className={cn(
                      buttonVariants({
                        variant: concluido ? "outline" : "default",
                      }),
                      "max-md:self-start",
                    )}
                    aria-label={`${concluido ? "Rever" : iniciado ? "Continuar" : "Começar"} ${curso.titulo}`}
                  >
                    {concluido ? "Rever" : iniciado ? "Continuar" : "Começar"}
                  </Link>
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
            <h2 className="text-titulo-3">
              Certificado da jornada {jornada.nome}
            </h2>
            <p className="text-muted-foreground">
              {certificado === undefined
                ? cursos.length === 1
                  ? "Conclua o curso desta jornada para receber o certificado com selo digital."
                  : `Conclua os ${cursos.length} cursos desta jornada para receber o certificado com selo digital.`
                : `Emitido em ${formatarDataLonga(certificado.emitidoEm)}. Selo ${certificado.codigoSelo}.`}
            </p>
          </div>
        </section>
      </Card>
    </div>
  );
}
