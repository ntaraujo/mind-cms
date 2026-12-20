import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { Carregando } from "../componentes/estados";
import { EstruturaAluno } from "../componentes/estrutura";
import { chamar } from "../contrato/erros";
import { destinoDaConta } from "../lib/papeis";

/** Toda tela do aluno passa por aqui: sem sessão, volta para o login. */
export const Route = createFileRoute("/_aluno")({
  beforeLoad: async ({ context, location }) => {
    const resultado = await chamar(context.cliente.identidade.sessaoAtual());
    if (!resultado.ok && resultado.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!resultado.ok) throw new Error(resultado.mensagem);
    const destino = destinoDaConta(resultado.valor.papeis);
    if (destino !== "/inicio") throw redirect({ to: destino });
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
  const { perfil, cliente } = Route.useRouteContext();
  return (
    <EstruturaAluno sessao={perfil} cliente={cliente}>
      <Outlet />
    </EstruturaAluno>
  );
}
