import { useEffect, useState } from "react";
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
} from "../../componentes/blocos";
import { EtiquetaJornada } from "../../componentes/pilar";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { PlayerAula } from "../../componentes/video";
import { chamar } from "../../contrato/erros";
import { cn } from "@/lib/utils";
import { formatarDuracao } from "../../lib/formato";
import { Card } from "@/componentes/ui/card";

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

const etapas = [
  { ancora: "aprender", rotulo: "Aprender" },
  { ancora: "aplicar", rotulo: "Aplicar" },
  { ancora: "refletir", rotulo: "Refletir" },
] as const;

function TelaAula() {
  const { aula, curso, modulo, anterior, proxima, progresso } =
    Route.useLoaderData();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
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
  };

  const textos = aula.blocos.filter((bloco) => bloco.tipo === "texto");
  const aplique = aula.blocos.filter((bloco) => bloco.tipo === "aplique");
  const reflita = aula.blocos.filter((bloco) => bloco.tipo === "reflita");
  const referencias = aula.blocos.filter(
    (bloco) => bloco.tipo === "referencias",
  );

  return (
    <article className="flex flex-col gap-10 pt-4 md:pt-6">
      <nav
        aria-label="Você está em"
        className="flex flex-wrap items-center gap-x-2 text-sm"
      >
        <Link
          to="/cursos/$cursoId"
          params={{ cursoId: curso.id }}
          className="inline-flex min-h-11 items-center gap-1.5 font-bold underline-offset-4 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {curso.titulo}
        </Link>
        <span aria-hidden className="text-cinza-300">
          /
        </span>
        <span className="text-cinza-300">
          Módulo {modulo.posicao} · {modulo.titulo}
        </span>
      </nav>

      <header className="flex flex-col gap-4">
        <EtiquetaJornada
          pilar={pilar}
          nome={curso.jornada.nome}
          tema={curso.jornada.tema}
          className="w-fit"
        />
        <h1 className="leitura text-titulo-2 md:text-[2.5rem] md:leading-[1.06] md:tracking-[-0.035em]">
          {aula.titulo}
        </h1>
        <p className="leitura text-corpo text-cinza-300">{aula.resumo}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-cinza-300">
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
            <span className="inline-flex items-center gap-1.5 rounded-pilula bg-check-16 px-3 py-1 font-bold text-dark">
              <Check aria-hidden className="size-4" />
              Concluída
            </span>
          ) : null}
        </p>
        <nav aria-label="Etapas da aula">
          <ol className="flex flex-wrap gap-2">
            {etapas.map((etapa, indice) => (
              <li key={etapa.ancora}>
                <a
                  href={`#${etapa.ancora}`}
                  className="inline-flex h-11 items-center gap-2 rounded-pilula bg-light px-4 text-sm font-bold transition-colors hover:bg-cinza-100"
                >
                  <span aria-hidden className="text-cinza-300">
                    {indice + 1}
                  </span>
                  {etapa.rotulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      {aula.formato === "video" && progresso.formato === "video" ? (
        <PlayerAula
          cliente={cliente}
          aulaId={aula.id}
          titulo={aula.titulo}
          video={aula.video}
          progresso={progresso}
          aoRegistrar={(resultado) => {
            aoEmitir(resultado.certificadosEmitidos);
            if (resultado.progresso.situacao !== progresso.situacao)
              void router.invalidate();
          }}
        />
      ) : null}

      <section
        id="aprender"
        aria-label="Aprender"
        className="flex scroll-mt-24 flex-col gap-8"
      >
        {textos.map((bloco, indice) => (
          <BlocoTexto key={indice} bloco={bloco} />
        ))}
      </section>

      <section id="aplicar" aria-label="Aplicar" className="scroll-mt-24">
        {aplique.map((bloco, indice) => (
          <BlocoAplique key={indice} bloco={bloco} pilar={pilar} />
        ))}
      </section>

      <section id="refletir" aria-label="Refletir" className="scroll-mt-24">
        {reflita.map((bloco, indice) => (
          <BlocoReflita key={indice} bloco={bloco} />
        ))}
      </section>

      {referencias.map((bloco, indice) => (
        <BlocoReferencias key={indice} bloco={bloco} />
      ))}

      {certificados.length > 0 ? (
        <div
          role="status"
          className="flex animate-revelar items-center gap-4 rounded-cartao bg-check-16 p-6"
        >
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
        </div>
      ) : null}

      <Card
        asChild
        className="gap-4 p-5 md:flex-row md:items-center md:justify-between md:p-6"
      >
        <footer>
          <div className="flex flex-col gap-1">
            {concluida ? (
              <p className="inline-flex items-center gap-2 font-bold">
                <Check aria-hidden className="size-5" />
                Aula concluída
              </p>
            ) : aula.formato === "texto" ? (
              <p className="font-bold">Terminou a leitura e o exercício?</p>
            ) : (
              <p className="font-bold">
                Esta aula conclui sozinha depois que você assistir à maior parte
                do vídeo.
              </p>
            )}
            {erro === null ? null : (
              <p role="alert" className="text-sm font-bold text-coral-escuro">
                {erro}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {!concluida && aula.formato === "texto" ? (
              <Button onClick={concluirTexto} disabled={concluindo}>
                {concluindo ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <Check aria-hidden />
                )}
                Marcar como concluída
              </Button>
            ) : null}
            {proxima === null ? (
              <Link
                to="/cursos/$cursoId"
                params={{ cursoId: curso.id }}
                className={buttonVariants({
                  variant: concluida ? "default" : "outline",
                })}
              >
                Voltar ao curso
              </Link>
            ) : (
              <Link
                to="/aulas/$aulaId"
                params={{ aulaId: proxima.id }}
                className={buttonVariants({
                  variant: concluida ? "default" : "outline",
                })}
              >
                Próxima aula
                <ArrowRight aria-hidden />
              </Link>
            )}
          </div>
        </footer>
      </Card>

      <nav
        aria-label="Outras aulas do curso"
        className="grid gap-3 md:grid-cols-2"
      >
        {anterior === null ? (
          <span />
        ) : (
          <Link
            to="/aulas/$aulaId"
            params={{ aulaId: anterior.id }}
            className="flex min-h-16 flex-col justify-center rounded-quadro px-4 py-3 transition-colors hover:bg-light"
          >
            <span className="text-sm text-cinza-300">Aula anterior</span>
            <span className="font-bold">{anterior.titulo}</span>
          </Link>
        )}
        {proxima === null ? null : (
          <Link
            to="/aulas/$aulaId"
            params={{ aulaId: proxima.id }}
            className={cn(
              "flex min-h-16 flex-col justify-center rounded-quadro px-4 py-3 text-right transition-colors hover:bg-light",
            )}
          >
            <span className="text-sm text-cinza-300">Próxima aula</span>
            <span className="font-bold">{proxima.titulo}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
