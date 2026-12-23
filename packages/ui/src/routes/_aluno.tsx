import { useEffect } from "react";
import {
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";

import { CascaCarregando, esqueletoDoCaminho } from "../componentes/esqueletos";
import { TelaErro } from "../componentes/estados";
import { EstruturaAluno } from "../componentes/estrutura";
import { chamar } from "../contrato/erros";
import { exigirAluno } from "../lib/sessao-aluno";
import { prepararFiltroEmSegundoPlano } from "../privacidade/filtro";

/** Toda tela do aluno com o menu passa por aqui. */
export const Route = createFileRoute("/_aluno")({
  beforeLoad: ({ context, location }) =>
    exigirAluno(context.cliente, location.href),
  // O nome e o e-mail do menu: lidos ao entrar nas telas do aluno, não a
  // cada navegação entre elas. "Tentar de novo" invalida e lê de novo.
  loader: ({ context }) => chamar(context.cliente.identidade.perfil()),
  shouldReload: false,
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
  const perfil = Route.useLoaderData();
  // O tutor precisa do filtro: prepara já, sem avisar.
  useEffect(() => prepararFiltroEmSegundoPlano(), []);
  if (!acesso.ok) return <TelaErro error={acesso.erro} />;
  if (!perfil.ok) return <TelaErro error={perfil.erro} />;
  const { sessao } = acesso;
  return (
    <EstruturaAluno
      key={JSON.stringify([sessao.empresaId, sessao.usuarioId])}
      sessao={perfil.valor}
      papeis={sessao.papeis}
      cliente={cliente}
    >
      <Outlet />
    </EstruturaAluno>
  );
}
