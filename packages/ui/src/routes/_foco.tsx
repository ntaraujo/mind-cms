import { useEffect } from "react";
import { Outlet, createFileRoute } from "@tanstack/react-router";

import { EsqueletoGenerico } from "../componentes/esqueletos";
import { TelaErro } from "../componentes/estados";
import { exigirAluno } from "../lib/sessao-aluno";
import { prepararFiltroEmSegundoPlano } from "../privacidade/filtro";

/**
 * Telas do aluno em tela cheia, sem o menu: o perfil inicial e o check-in.
 * Cada uma traz no topo o jeito de sair dela.
 */
export const Route = createFileRoute("/_foco")({
  beforeLoad: ({ context, location }) =>
    exigirAluno(context.cliente, location.href),
  pendingComponent: () => (
    <div className="mx-auto w-full max-w-3xl px-5 pt-[72px] md:px-10">
      <EsqueletoGenerico />
    </div>
  ),
  component: LayoutFoco,
});

function LayoutFoco() {
  const { acesso } = Route.useRouteContext();
  // A pergunta aberta do perfil inicial passa pelo filtro: prepara já.
  useEffect(() => prepararFiltroEmSegundoPlano(), []);
  if (!acesso.ok) return <TelaErro error={acesso.erro} />;
  return <Outlet />;
}
