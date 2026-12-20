import type { ReactNode } from "react";
import {
  Link,
  useRouter,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import { Button } from "@/componentes/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/componentes/ui/card";
import { Skeleton } from "@/componentes/ui/skeleton";

export function EstadoVazio({
  titulo,
  nivel = "h3",
  children,
  acao,
}: {
  titulo: string;
  /** O nível do título segue a seção onde o estado aparece. */
  nivel?: "h2" | "h3";
  children: ReactNode;
  acao?: ReactNode;
}) {
  const Titulo = nivel;
  return (
    <Card className="items-start md:p-8">
      <CardHeader className="w-full">
        <CardTitle asChild>
          <Titulo>{titulo}</Titulo>
        </CardTitle>
        <CardDescription className="leitura text-base">
          {children}
        </CardDescription>
      </CardHeader>
      {acao}
    </Card>
  );
}

function TelaDeAviso({
  rotulo,
  titulo,
  children,
}: {
  rotulo: string;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="flex max-w-xl flex-col gap-4 py-12 md:py-20">
      <p className="rotulo">{rotulo}</p>
      <h1 className="text-titulo-2">{titulo}</h1>
      {children}
    </section>
  );
}

/** As telas da equipe da plataforma voltam ao painel, não ao app do aluno. */
const usePainelDaPlataforma = () =>
  useRouterState({
    select: (estado) => estado.location.pathname.startsWith("/plataforma"),
  });

/** Falha explícita: mostra a causa original, sem tentar de novo escondido. */
export function TelaErro({ error }: ErrorComponentProps) {
  const router = useRouter();
  const plataforma = usePainelDaPlataforma();
  return (
    <TelaDeAviso
      rotulo="Algo falhou"
      titulo="Não conseguimos carregar esta tela."
    >
      <p className="leitura text-muted-foreground">
        O motivo aparece abaixo. Você pode tentar de novo ou voltar{" "}
        {plataforma ? "ao painel" : "ao início"}.
      </p>
      <pre className="overflow-x-auto rounded-quadro bg-card p-4 text-sm whitespace-pre-wrap text-muted-foreground">
        {error instanceof Error ? error.message : String(error)}
      </pre>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void router.invalidate()}>Tentar de novo</Button>
        <Button variant="outline" asChild>
          {plataforma ? (
            <Link to="/plataforma">Voltar ao painel</Link>
          ) : (
            <Link to="/inicio">Ir para o início</Link>
          )}
        </Button>
      </div>
    </TelaDeAviso>
  );
}

export function TelaNaoEncontrada() {
  const plataforma = usePainelDaPlataforma();
  if (plataforma) {
    return (
      <TelaDeAviso
        rotulo="Não encontrado"
        titulo="Não achamos este item no painel."
      >
        <p className="leitura text-muted-foreground">
          Ele pode ter sido excluído ou o endereço está incompleto.
        </p>
        <div>
          <Button asChild>
            <Link to="/plataforma">Voltar ao painel</Link>
          </Button>
        </div>
      </TelaDeAviso>
    );
  }
  return (
    <TelaDeAviso
      rotulo="Não encontrado"
      titulo="Esta página não existe ou não faz parte do seu pacote."
    >
      <p className="leitura text-muted-foreground">
        O catálogo mostra só os cursos que a sua empresa contratou.
      </p>
      <div>
        <Button asChild>
          <Link to="/catalogo">Ver o catálogo</Link>
        </Button>
      </div>
    </TelaDeAviso>
  );
}

/** Esqueleto com o mesmo respiro do conteúdo, para a troca de tela não pular. */
export function Carregando() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-6 pt-4 md:pt-6"
    >
      <span className="sr-only">Carregando</span>
      <Skeleton className="h-4 w-28 rounded-pilula" />
      <Skeleton className="h-12 w-3/4 max-w-lg rounded-pilula" />
      <Skeleton className="h-44 w-full rounded-cartao bg-card" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-cartao bg-card" />
        <Skeleton className="h-56 w-full rounded-cartao bg-card" />
      </div>
    </div>
  );
}
