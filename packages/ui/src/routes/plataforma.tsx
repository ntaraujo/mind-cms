import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { Carregando } from "@/componentes/estados";
import { EstruturaPlataforma } from "@/componentes/estrutura-plataforma";
import { enviarFormulario, lerComPrazo } from "@/lib/envio-formulario";
import { destinoDaConta } from "@/lib/papeis";

/**
 * Toda tela da equipe da plataforma passa por aqui. Sem sessão, volta para o
 * login; quem não tem o papel vai para o próprio destino, que nunca manda
 * para cá (só a conta com o papel plataforma tem este destino).
 * O servidor recusa as rotas da plataforma a quem não tem o papel.
 */
export const Route = createFileRoute("/plataforma")({
  beforeLoad: async ({ context, location }) => {
    const resultado = await enviarFormulario((signal) =>
      context.cliente.identidade.sessaoAtual(undefined, { signal }),
    );
    if (!resultado.ok && resultado.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!resultado.ok) throw resultado.erro;
    if (!resultado.valor.papeis.includes("plataforma")) {
      throw redirect({ to: destinoDaConta(resultado.valor.papeis) });
    }
    const perfil = await lerComPrazo((signal) =>
      context.cliente.identidade.perfil(undefined, { signal }),
    );
    return { sessao: resultado.valor, perfil };
  },
  pendingComponent: () => (
    <div className="mx-auto w-full max-w-[1120px] px-5 pt-[72px] md:px-10">
      <Carregando />
    </div>
  ),
  component: LayoutPlataforma,
});

function LayoutPlataforma() {
  const { perfil, cliente } = Route.useRouteContext();
  return (
    <EstruturaPlataforma perfil={perfil} cliente={cliente}>
      <Outlet />
    </EstruturaPlataforma>
  );
}
