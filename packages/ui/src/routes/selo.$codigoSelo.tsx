import { createFileRoute, notFound } from "@tanstack/react-router";
import { Award, BadgeCheck } from "lucide-react";

import { PaginaAvulsa } from "@/componentes/pagina-avulsa";
import { Card } from "@/componentes/ui/card";
import { chamar } from "@/contrato/erros";
import { formatarDataLonga } from "@/lib/formato";

/** Página pública do selo: confirma o certificado para quem não tem conta. */
export const Route = createFileRoute("/selo/$codigoSelo")({
  loader: async ({ context: { cliente }, params }) => {
    const selo = await chamar(
      cliente.progresso.selo({ codigoSelo: params.codigoSelo }),
    );
    if (!selo.ok && selo.codigo === "NAO_ENCONTRADO") throw notFound();
    if (!selo.ok) throw new Error(selo.mensagem);
    return selo.valor;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData === undefined
            ? "Selo · Trilhas"
            : `${loaderData.titulo}: certificado de ${loaderData.pessoa} · Trilhas`,
      },
    ],
  }),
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

function TelaSelo() {
  const selo = Route.useLoaderData();
  return (
    <PaginaAvulsa>
      <Card className="items-center gap-5 p-8 text-center md:p-10">
        <span
          aria-hidden
          className="grid size-16 place-items-center rounded-redondo bg-dark"
        >
          <Award className="size-8 text-light" />
        </span>
        <p className="rotulo">
          {selo.tipo === "curso"
            ? "Certificado de curso"
            : "Certificado de jornada"}
        </p>
        <h1 className="text-titulo-2">{selo.titulo}</h1>
        <p className="text-corpo">
          Concluído por <strong>{selo.pessoa}</strong> em{" "}
          {formatarDataLonga(selo.emitidoEm)}.
        </p>
        <p className="inline-flex items-center gap-2 rounded-pilula bg-cinza-50 px-4 py-2 text-sm font-bold">
          <BadgeCheck aria-hidden className="size-4" />
          Selo {selo.codigoSelo}
        </p>
      </Card>
    </PaginaAvulsa>
  );
}
