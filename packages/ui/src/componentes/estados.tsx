import type { ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";

import { Button } from "@/componentes/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/componentes/ui/card";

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
    <Card className="items-center py-10 text-center md:p-12">
      <CardHeader className="w-full justify-items-center">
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

/**
 * Falha explícita: mostra a causa original, sem tentar de novo escondido.
 * Serve à rota que falhou e à tela que recebeu a falha como valor do loader.
 */
export function TelaErro({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <TelaDeAviso
      rotulo="Algo falhou"
      titulo="Não conseguimos carregar esta tela."
    >
      <p className="leitura text-muted-foreground">
        O motivo aparece abaixo. Você pode tentar de novo ou voltar ao início.
      </p>
      <pre className="overflow-x-auto rounded-quadro bg-card p-4 text-sm whitespace-pre-wrap text-muted-foreground">
        {error instanceof Error ? error.message : String(error)}
      </pre>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void router.invalidate()}>Tentar de novo</Button>
        <Button variant="outline" asChild>
          <Link to="/inicio">Ir para o início</Link>
        </Button>
      </div>
    </TelaDeAviso>
  );
}

export function TelaNaoEncontrada() {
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
