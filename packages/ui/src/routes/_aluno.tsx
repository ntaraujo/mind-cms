import { useEffect } from "react";
import {
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";

import { CascaCarregando, esqueletoDoCaminho } from "../componentes/esqueletos";
import { TelaErro } from "../componentes/estados";
import { EstruturaAluno } from "../componentes/estrutura";
import { ProvedorConclusaoAula } from "../componentes/conclusao-aula";
import { exigirAluno } from "../lib/sessao-aluno";
import { prepararFiltroEmSegundoPlano } from "../privacidade/filtro";

/** Toda tela do aluno com o menu passa por aqui. */
export const Route = createFileRoute("/_aluno")({
  beforeLoad: ({ context, location }) =>
    exigirAluno(context.cliente, location.href),
  pendingComponent: CarregandoAluno,
  component: LayoutAluno,
});

/** Enquanto a sessão é conferida: o menu e o esqueleto da tela pedida. */
function CarregandoAluno() {
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const Esqueleto = esqueletoDoCaminho(caminho);
  return (
    <CascaCarregando larguraMaxima="aluno">
      <Esqueleto />
    </CascaCarregando>
  );
}

function LayoutAluno() {
  const { acesso, cliente } = Route.useRouteContext();
  // O tutor precisa do filtro: prepara já, sem avisar.
  useEffect(() => prepararFiltroEmSegundoPlano(), []);
  if (!acesso.ok) return <TelaErro error={acesso.erro} />;
  const { sessao, perfil } = acesso;
  return (
    <EstruturaAluno
      key={JSON.stringify([sessao.empresaId, sessao.usuarioId])}
      sessao={perfil}
      papeis={sessao.papeis}
      cliente={cliente}
    >
      <ProvedorConclusaoAula>
        <Outlet />
      </ProvedorConclusaoAula>
    </EstruturaAluno>
  );
}
