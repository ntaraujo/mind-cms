import { useEffect } from "react";
import { Outlet, createFileRoute } from "@tanstack/react-router";

import { Carregando } from "../componentes/estados";
import { EstruturaAluno } from "../componentes/estrutura";
import { ProvedorConclusaoAula } from "../componentes/conclusao-aula";
import { exigirAluno } from "../lib/sessao-aluno";
import { prepararFiltroEmSegundoPlano } from "../privacidade/filtro";

/** Toda tela do aluno com o menu passa por aqui. */
export const Route = createFileRoute("/_aluno")({
  beforeLoad: ({ context, location }) =>
    exigirAluno(context.cliente, location.href),
  pendingComponent: () => (
    <div className="mx-auto w-full max-w-[1120px] px-5 pt-[72px] md:px-10">
      <Carregando />
    </div>
  ),
  component: LayoutAluno,
});

function LayoutAluno() {
  const { perfil, sessao, cliente } = Route.useRouteContext();
  // O tutor precisa do filtro: prepara já, sem avisar.
  useEffect(() => prepararFiltroEmSegundoPlano(), []);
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
