import { createFileRoute } from "@tanstack/react-router";

import { QualidadeTutor } from "@/componentes/qualidade-tutor";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/plataforma/qualidade")({
  loader: ({ context: { cliente } }) =>
    comPrazo(120_000, "Prazo de leitura do relatório excedido", (signal) =>
      cliente.qualidadeTutor.ultimoRelatorio({}, { signal }),
    ),
  head: () => ({
    meta: [{ title: "Qualidade do tutor · Plataforma · Trilhas" }],
  }),
  component: TelaQualidade,
});

function TelaQualidade() {
  return <QualidadeTutor leitura={Route.useLoaderData()} />;
}
