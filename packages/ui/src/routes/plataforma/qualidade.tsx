import { createFileRoute } from "@tanstack/react-router";

import { EsqueletoPainel } from "@/componentes/esqueletos";
import { FalhaDaTela } from "@/componentes/plataforma/estados";
import { QualidadeTutor } from "@/componentes/qualidade-tutor";
import { executar } from "@/lib/chamada";

export const Route = createFileRoute("/plataforma/qualidade")({
  loader: ({ context: { cliente } }) =>
    executar((signal) =>
      cliente.qualidadeTutor.ultimoRelatorio({}, { signal }),
    ),
  pendingComponent: EsqueletoPainel,
  head: () => ({
    meta: [{ title: "Qualidade do tutor · Plataforma" }],
  }),
  component: TelaQualidade,
});

function TelaQualidade() {
  const leitura = Route.useLoaderData();
  if (!leitura.ok)
    return (
      <FalhaDaTela titulo="o relatório de qualidade do tutor" falha={leitura} />
    );
  return <QualidadeTutor leitura={leitura.valor} />;
}
