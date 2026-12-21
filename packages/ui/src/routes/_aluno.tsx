import { useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { Carregando } from "../componentes/estados";
import { EstruturaAluno } from "../componentes/estrutura";
import { ProvedorConclusaoAula } from "../componentes/conclusao-aula";
import { chamar } from "../contrato/erros";
import { destinoDaConta } from "../lib/papeis";
import { prepararFiltroEmSegundoPlano } from "../privacidade/filtro";

/** Toda tela do aluno passa por aqui: sem sessão, volta para o login. */
export const Route = createFileRoute("/_aluno")({
  beforeLoad: async ({ context, location }) => {
    const resultado = await chamar(context.cliente.identidade.sessaoAtual());
    if (!resultado.ok && resultado.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!resultado.ok) throw new Error(resultado.mensagem);
    // A área do aluno é de quem tem o papel; quem não tem vai ao destino da
    // conta, que nunca é esta área.
    if (!resultado.valor.papeis.includes("aluno")) {
      throw redirect({ to: destinoDaConta(resultado.valor.papeis) });
    }
    const perfil = await context.cliente.identidade.perfil();
    return { sessao: resultado.valor, perfil };
  },
  pendingComponent: () => (
    <div className="mx-auto w-full max-w-[1120px] px-5 pt-[72px] md:px-10">
      <Carregando />
    </div>
  ),
  component: LayoutAluno,
});

function LayoutAluno() {
  const { perfil, sessao, cliente } = Route.useRouteContext();
  // O tutor e o perfil inicial precisam do filtro: prepara já, sem avisar.
  useEffect(() => prepararFiltroEmSegundoPlano(), []);
  return (
    <EstruturaAluno sessao={perfil} papeis={sessao.papeis} cliente={cliente}>
      <ProvedorConclusaoAula
        key={JSON.stringify([sessao.empresaId, sessao.usuarioId])}
      >
        <Outlet />
      </ProvedorConclusaoAula>
    </EstruturaAluno>
  );
}
