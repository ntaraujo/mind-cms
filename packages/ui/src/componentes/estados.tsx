import type { ReactNode } from "react";
import { Link, type ErrorComponentProps } from "@tanstack/react-router";

import { buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";

export function EstadoVazio({
  titulo,
  children,
  acao,
}: {
  titulo: string;
  children: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <Card asChild className="items-start gap-3 p-6 md:p-8">
      <div>
        <h3 className="text-titulo-3">{titulo}</h3>
        <div className="leitura text-cinza-300">{children}</div>
        {acao}
      </div>
    </Card>
  );
}

function TelaCheia({
  rotulo,
  titulo,
  children,
}: {
  rotulo: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6 py-16">
      <p className="rotulo">{rotulo}</p>
      <h1 className="text-titulo-2">{titulo}</h1>
      {children}
    </main>
  );
}

/** Falha explícita: mostra a causa original, sem tentar de novo escondido. */
export function TelaErro({ error, reset }: ErrorComponentProps) {
  return (
    <TelaCheia
      rotulo="Algo falhou"
      titulo="Não conseguimos carregar esta tela."
    >
      <p className="leitura text-cinza-300">
        A causa foi registrada abaixo. Você pode tentar de novo ou voltar ao
        início.
      </p>
      <pre className="overflow-x-auto rounded-quadro bg-light p-4 text-sm whitespace-pre-wrap text-cinza-300">
        {error instanceof Error ? error.message : String(error)}
      </pre>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={buttonVariants()} onClick={reset}>
          Tentar de novo
        </button>
        <Link to="/inicio" className={buttonVariants({ variant: "outline" })}>
          Ir para o início
        </Link>
      </div>
    </TelaCheia>
  );
}

export function TelaNaoEncontrada() {
  return (
    <TelaCheia
      rotulo="Não encontrado"
      titulo="Esta página não existe ou não faz parte do seu pacote."
    >
      <p className="leitura text-cinza-300">
        O catálogo mostra só os cursos que a sua empresa contratou.
      </p>
      <div>
        <Link to="/catalogo" className={buttonVariants()}>
          Ver o catálogo
        </Link>
      </div>
    </TelaCheia>
  );
}

export function Carregando() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-4 py-2">
      <span className="sr-only">Carregando</span>
      <div className="h-10 w-2/3 max-w-md animate-pulse rounded-pilula bg-cinza-100" />
      <div className="h-40 w-full animate-pulse rounded-cartao bg-light" />
      <div className="h-40 w-full animate-pulse rounded-cartao bg-light" />
    </div>
  );
}
