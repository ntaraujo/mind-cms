import { useState } from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, Check, Copy, Share2 } from "lucide-react";

import type { SeloPublico } from "@mind/contrato";

import { TelaErro } from "@/componentes/estados";
import { PaginaAvulsa } from "@/componentes/pagina-avulsa";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";
import { formatarDataLonga } from "@/lib/formato";

const tipoDoSelo = (selo: SeloPublico) =>
  selo.tipo === "curso" ? "Certificado de curso" : "Certificado de jornada";

const descricaoDoSelo = (selo: SeloPublico) =>
  `${selo.pessoa} concluiu ${selo.tipo === "curso" ? "o curso" : "a jornada"} “${selo.titulo}” em ${formatarDataLonga(selo.emitidoEm)}. Certificado verificado pela Trilhas, selo ${selo.codigoSelo}.`;

/** Página pública do selo: confirma o certificado para quem não tem conta. */
export const Route = createFileRoute("/selo/$codigoSelo")({
  loader: async ({ context: { cliente }, params }) => {
    const selo = await chamar(
      cliente.progresso.selo({ codigoSelo: params.codigoSelo }),
    );
    if (!selo.ok && selo.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!selo.ok) return { ok: false, erro: selo.erro } as const;
    return { ok: true, selo: selo.valor } as const;
  },
  head: ({ loaderData }) => {
    if (loaderData === undefined || !loaderData.ok)
      return { meta: [{ title: "Selo · Trilhas" }] };
    const { selo } = loaderData;
    const titulo = `${selo.pessoa} · ${selo.titulo}`;
    const descricao = descricaoDoSelo(selo);
    return {
      meta: [
        { title: `${titulo} · Trilhas` },
        { name: "description", content: descricao },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Trilhas" },
        {
          property: "og:title",
          content: `${tipoDoSelo(selo)}: ${titulo}`,
        },
        { property: "og:description", content: descricao },
      ],
    };
  },
  notFoundComponent: () => (
    <PaginaAvulsa>
      <h1 className="text-titulo-2">Selo não encontrado</h1>
      <p className="text-muted-foreground">
        Confira o endereço: nenhum certificado tem este código.
      </p>
    </PaginaAvulsa>
  ),
  component: TelaSelo,
});

/** O certificado em si: pensado para caber inteiro numa captura de tela. */
function Certificado({ selo }: { selo: SeloPublico }) {
  return (
    <article
      aria-label={tipoDoSelo(selo)}
      className="superficie-escura relative isolate flex flex-col gap-10 overflow-hidden rounded-cartao bg-dark p-7 text-light md:gap-14 md:p-12"
    >
      <span
        aria-hidden
        className="absolute -top-24 -right-24 -z-10 size-64 rounded-redondo bg-coral opacity-90 md:-top-28 md:-right-28 md:size-80"
      />
      <span
        aria-hidden
        className="absolute -bottom-16 -left-10 -z-10 size-40 rounded-redondo border-[18px] border-cinza-300"
      />

      <div className="flex items-center gap-3 text-lg font-black tracking-[-0.03em]">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-quadro bg-light"
        >
          <span className="size-3 rounded-redondo bg-coral" />
        </span>
        Trilhas
      </div>

      <div className="flex flex-col gap-4">
        <p className="text-sm font-bold tracking-[0.04em] text-cinza-100 uppercase">
          {tipoDoSelo(selo)}
        </p>
        <p className="text-cinza-100">Certificamos que</p>
        <h1 className="text-titulo-2 break-words md:text-titulo-1">
          {selo.pessoa}
        </h1>
        <p className="text-cinza-100">
          concluiu {selo.tipo === "curso" ? "o curso" : "a jornada"}
        </p>
        <p className="text-titulo-3 md:text-titulo-2">
          {selo.titulo}
          <span className="text-coral">.</span>
        </p>
      </div>

      <dl className="grid gap-5 border-t border-cinza-300 pt-6 text-sm sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-cinza-100">Emitido em</dt>
          <dd className="font-bold">{formatarDataLonga(selo.emitidoEm)}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-cinza-100">Código do selo</dt>
          <dd className="font-bold break-all">{selo.codigoSelo}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-cinza-100">Situação</dt>
          <dd className="inline-flex items-center gap-1.5 font-bold text-verde">
            <BadgeCheck aria-hidden className="size-4 shrink-0" />
            Verificado
          </dd>
        </div>
      </dl>
    </article>
  );
}

function TelaSelo() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <SeloCarregado selo={dados.selo} />;
}

function SeloCarregado({ selo }: { selo: SeloPublico }) {
  const [copiado, setCopiado] = useState<"sim" | "falhou" | null>(null);
  const endereco = new URL(
    `/selo/${encodeURIComponent(selo.codigoSelo)}`,
    window.location.origin,
  ).toString();
  const compartilharLinkedIn = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(endereco)}`;

  const copiar = async () => {
    const [erro] = await navigator.clipboard.writeText(endereco).then(
      () => [null],
      (causa: unknown) => [causa],
    );
    setCopiado(erro === null ? "sim" : "falhou");
  };

  return (
    <main className="flex min-h-dvh flex-col items-center px-5 py-8 md:py-14">
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <Certificado selo={selo} />

        <section
          aria-label="Verificação"
          className="flex items-start gap-3 rounded-quadro bg-card p-5"
        >
          <BadgeCheck
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-check"
          />
          <div className="flex flex-col gap-1">
            <p className="font-bold">Certificado verificado pela Trilhas</p>
            <p className="text-sm text-muted-foreground">
              Esta página é emitida pela Trilhas e confirma que {selo.pessoa}{" "}
              concluiu {selo.tipo === "curso" ? "o curso" : "a jornada"} em{" "}
              {formatarDataLonga(selo.emitidoEm)}. Código {selo.codigoSelo}.
            </p>
          </div>
        </section>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-3">
            <a
              href={compartilharLinkedIn}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "default" })}
            >
              <Share2 aria-hidden />
              Compartilhar no LinkedIn
            </a>
            <Button variant="outline" onClick={() => void copiar()}>
              {copiado === "sim" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copiado === "sim" ? "Link copiado" : "Copiar link"}
            </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {copiado === "falhou"
              ? "O navegador não deixou copiar. Copie o endereço da barra do navegador."
              : null}
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
        >
          Conhecer a Trilhas
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </main>
  );
}
