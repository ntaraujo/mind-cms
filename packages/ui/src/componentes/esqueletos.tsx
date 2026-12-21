import type { ReactNode } from "react";

import { Skeleton } from "@/componentes/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Esqueletos de carregamento: cada tela tem o formato aproximado do que vai
 * aparecer, com as mesmas margens, para a troca pelo conteúdo não pular. A
 * pulsação para quando o aparelho pede menos movimento (styles.css).
 */

const Barra = ({ className }: { className: string }) => (
  <Skeleton className={cn("rounded-pilula", className)} />
);

const Cartao = ({ className }: { className: string }) => (
  <Skeleton className={cn("rounded-cartao bg-card", className)} />
);

/** A página em si: o mesmo respiro do topo das telas do aluno. */
function Pagina({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col gap-10 pt-4 md:pt-6", className)}
    >
      <span className="sr-only">Carregando</span>
      {children}
    </div>
  );
}

/** Título da tela, com a linha de apoio quando a tela tem uma. */
const Titulo = ({ apoio = true }: { apoio?: boolean }) => (
  <div className="flex flex-col gap-3">
    <Barra className="h-10 w-3/5 max-w-md md:h-14" />
    {apoio ? <Barra className="h-4 w-4/5 max-w-lg" /> : null}
  </div>
);

const Voltar = () => <Barra className="h-4 w-40" />;

/** Qualquer tela sem esqueleto próprio. */
export function EsqueletoGenerico() {
  return (
    <Pagina>
      <Titulo />
      <Cartao className="h-44 w-full" />
      <div className="grid gap-4 md:grid-cols-2">
        <Cartao className="h-48 w-full" />
        <Cartao className="h-48 w-full" />
      </div>
    </Pagina>
  );
}

export function EsqueletoInicio() {
  return (
    <Pagina>
      <Titulo />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:gap-x-10">
        <div className="flex flex-col gap-8">
          <Skeleton className="h-48 w-full rounded-cartao" />
          <div className="flex flex-col gap-3">
            <Barra className="h-5 w-40" />
            <Cartao className="h-28 w-full" />
            <Cartao className="h-28 w-full" />
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Cartao className="h-32 w-full" />
          <Cartao className="h-28 w-full" />
          <Cartao className="h-40 w-full" />
        </div>
      </div>
    </Pagina>
  );
}

export function EsqueletoCatalogo() {
  return (
    <Pagina>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <Titulo />
        <Barra className="h-12 w-full md:w-80" />
      </div>
      <div className="flex gap-2">
        <Barra className="h-10 w-24" />
        <Barra className="h-10 w-24" />
        <Barra className="h-10 w-24" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, indice) => (
          <Cartao key={indice} className="h-64 w-full" />
        ))}
      </div>
    </Pagina>
  );
}

/** Curso e jornada: volta, cabeçalho e a lista de módulos ou cursos. */
export function EsqueletoCurso() {
  return (
    <Pagina>
      <Voltar />
      <div className="flex max-w-3xl flex-col gap-4">
        <Barra className="h-7 w-32" />
        <Barra className="h-12 w-4/5 md:h-14" />
        <Barra className="h-4 w-full" />
        <Barra className="h-4 w-2/3" />
      </div>
      <div className="flex max-w-3xl flex-col gap-3">
        {Array.from({ length: 4 }, (_, indice) => (
          <Cartao key={indice} className="h-20 w-full" />
        ))}
      </div>
    </Pagina>
  );
}

export function EsqueletoAula() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="@container/aula pt-4 md:pt-6"
    >
      <span className="sr-only">Carregando</span>
      <div className="@2xl/aula:grid @2xl/aula:grid-cols-[2.75rem_minmax(0,1fr)] @2xl/aula:gap-6 @[52rem]/aula:grid-cols-[minmax(0,1fr)_15rem] @[52rem]/aula:gap-10">
        <Cartao className="hidden h-96 w-full @2xl/aula:block @[52rem]/aula:order-last" />
        <div className="flex max-w-3xl flex-col gap-10">
          <div className="flex flex-col gap-5">
            <Barra className="h-4 w-72" />
            <Barra className="h-7 w-32" />
            <Barra className="h-12 w-4/5 md:h-14" />
            <Barra className="h-4 w-40" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Barra className="h-8 w-full" />
            <Barra className="h-8 w-full" />
            <Barra className="h-8 w-full" />
          </div>
          <Skeleton className="aspect-video w-full rounded-cartao" />
          <div className="flex flex-col gap-3">
            <Barra className="h-4 w-full" />
            <Barra className="h-4 w-11/12" />
            <Barra className="h-4 w-3/4" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function EsqueletoEventos() {
  return (
    <Pagina>
      <Titulo />
      <div className="flex gap-2">
        <Barra className="h-10 w-28" />
        <Barra className="h-10 w-28" />
      </div>
      <div className="flex flex-col gap-4">
        {Array.from({ length: 4 }, (_, indice) => (
          <Cartao key={indice} className="h-32 w-full" />
        ))}
      </div>
    </Pagina>
  );
}

export function EsqueletoEvento() {
  return (
    <Pagina className="gap-8">
      <Voltar />
      <Titulo />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <Cartao className="h-72 w-full" />
        <Cartao className="h-48 w-full" />
      </div>
    </Pagina>
  );
}

export function EsqueletoIngresso() {
  return (
    <Pagina className="gap-8">
      <div className="flex flex-col gap-3">
        <Voltar />
        <Barra className="h-10 w-56 md:h-14" />
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Cartao className="h-96 w-full" />
        <Cartao className="h-56 w-full md:h-96" />
      </div>
    </Pagina>
  );
}

export function EsqueletoProgresso() {
  return (
    <Pagina className="gap-12">
      <Titulo />
      <div className="grid gap-4 sm:grid-cols-3">
        <Cartao className="h-28 w-full" />
        <Cartao className="h-28 w-full" />
        <Cartao className="h-28 w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Barra className="h-6 w-40" />
        <Cartao className="h-24 w-full" />
        <Cartao className="h-24 w-full" />
      </div>
    </Pagina>
  );
}

export function EsqueletoAvisos() {
  return (
    <Pagina className="max-w-3xl gap-6">
      <div className="flex items-end justify-between gap-4">
        <Barra className="h-10 w-40 md:h-14" />
        <Barra className="h-10 w-36" />
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, indice) => (
          <Cartao key={indice} className="h-20 w-full" />
        ))}
      </div>
    </Pagina>
  );
}

export function EsqueletoConfiguracoes() {
  return (
    <Pagina className="max-w-3xl">
      <Titulo />
      <Cartao className="h-40 w-full" />
      <Cartao className="h-56 w-full" />
      <Cartao className="h-40 w-full" />
    </Pagina>
  );
}

export function EsqueletoTutor() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-dvh flex-col px-4 pt-2 pb-3 md:h-[calc(100dvh-6rem)] md:p-0"
    >
      <span className="sr-only">Carregando</span>
      <div className="flex flex-col gap-2 pb-3">
        <Barra className="h-8 w-32" />
        <Barra className="h-4 w-4/5 max-w-lg" />
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end gap-4 py-2">
        <Skeleton className="ml-auto h-12 w-1/2 rounded-cartao" />
        <Cartao className="h-32 w-11/12" />
      </div>
      <Cartao className="mx-auto mt-3 h-24 w-full max-w-3xl" />
    </div>
  );
}

/** Painel da empresa: título, números e o quadro principal. */
export function EsqueletoPainel() {
  return (
    <Pagina>
      <Titulo />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 3 }, (_, indice) => (
          <Barra key={indice} className="h-11 w-24 rounded-pilula" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, indice) => (
          <Cartao key={indice} className="h-40 w-full" />
        ))}
      </div>
      <Cartao className="h-72 w-full" />
    </Pagina>
  );
}

/**
 * Casca das áreas com menu, enquanto a sessão é conferida: o menu lateral
 * (ou o cabeçalho e a barra do celular) e a área da página com as mesmas
 * margens da tela carregada.
 */
export function CascaCarregando({
  larguraMaxima,
  children,
}: {
  larguraMaxima: "aluno" | "painel";
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[88px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)]">
      <div aria-hidden className="hidden flex-col gap-8 px-4 py-4 md:flex">
        <div className="flex items-center gap-3 pl-[10px]">
          <Skeleton className="size-9 shrink-0 rounded-quadro" />
          <Barra className="hidden h-5 w-24 xl:block" />
        </div>
        <div className="flex flex-col gap-1">
          {Array.from({ length: 4 }, (_, indice) => (
            <Barra key={indice} className="h-12 w-full" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <div
          aria-hidden
          className="flex h-[72px] items-center justify-between px-5 md:hidden"
        >
          <Skeleton className="size-9 rounded-quadro" />
          <Skeleton className="size-9 rounded-redondo" />
        </div>
        <div
          className={cn(
            "mx-auto w-full flex-1 px-5 pt-2 pb-32 md:px-10 md:pt-8 md:pb-16",
            larguraMaxima === "aluno" ? "max-w-[1120px]" : "max-w-[1200px]",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** Antes de qualquer área existir: só a marca, no meio da tela. */
export function CarregandoInicial() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-dvh place-items-center px-5"
    >
      <span className="sr-only">Carregando</span>
      <span
        aria-hidden
        className="grid size-12 animate-pulse place-items-center rounded-quadro bg-primary"
      >
        <span className="size-4 rounded-redondo bg-coral" />
      </span>
    </div>
  );
}

/** Qual esqueleto mostrar para um caminho do aluno, no primeiro carregamento. */
export const esqueletoDoCaminho = (caminho: string) => {
  if (caminho.startsWith("/inicio")) return EsqueletoInicio;
  if (caminho.startsWith("/catalogo")) return EsqueletoCatalogo;
  if (caminho.startsWith("/cursos") || caminho.startsWith("/jornadas"))
    return EsqueletoCurso;
  if (caminho.startsWith("/aulas")) return EsqueletoAula;
  if (caminho.startsWith("/eventos") && caminho.endsWith("/ingresso"))
    return EsqueletoIngresso;
  if (caminho === "/eventos" || caminho === "/eventos/")
    return EsqueletoEventos;
  if (caminho.startsWith("/eventos")) return EsqueletoEvento;
  if (caminho.startsWith("/progresso")) return EsqueletoProgresso;
  if (caminho.startsWith("/notificacoes")) return EsqueletoAvisos;
  if (caminho.startsWith("/privacidade")) return EsqueletoConfiguracoes;
  if (caminho.startsWith("/tutor")) return EsqueletoTutor;
  return EsqueletoGenerico;
};
