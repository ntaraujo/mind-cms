import {
  Navigate,
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";

import { CascaCarregando, EsqueletoPainel } from "@/componentes/esqueletos";
import { FalhaDaTela } from "@/componentes/plataforma/estados";
import { EstruturaPlataforma } from "@/componentes/plataforma/estrutura";
import { executar } from "@/lib/chamada";
import { destinoDaConta } from "@/lib/papeis";

/**
 * Toda tela da equipe da plataforma passa por aqui. O servidor diz quem é a
 * sessão; quem não entrou vai para a entrada, e quem não é da plataforma vai
 * para a própria área. A decisão é um valor, sem exceção lançada.
 */
export const Route = createFileRoute("/plataforma")({
  beforeLoad: async ({ context: { cliente } }) => {
    const sessao = await executar((signal) =>
      cliente.identidade.sessaoAtual(undefined, { signal }),
    );
    if (!sessao.ok) return { acesso: sessao };
    if (!sessao.valor.papeis.includes("plataforma"))
      return {
        acesso: {
          ok: true as const,
          valor: { tipo: "outra" as const, papeis: sessao.valor.papeis },
        },
      };
    const perfil = await executar((signal) =>
      cliente.identidade.perfil(undefined, { signal }),
    );
    if (!perfil.ok) return { acesso: perfil };
    return {
      acesso: {
        ok: true as const,
        valor: {
          tipo: "plataforma" as const,
          papeis: sessao.valor.papeis,
          perfil: perfil.valor,
        },
      },
    };
  },
  pendingComponent: () => (
    <CascaCarregando larguraMaxima="painel">
      <EsqueletoPainel />
    </CascaCarregando>
  ),
  head: () => ({ meta: [{ title: "Plataforma · Trilhas" }] }),
  component: LayoutPlataforma,
});

function LayoutPlataforma() {
  const { acesso, cliente } = Route.useRouteContext();
  const caminho = useRouterState({
    select: (estado) => estado.location.href,
  });
  const editorDeAula = useRouterState({
    select: (estado) => /\/aulas\/[^/]+$/.test(estado.location.pathname),
  });
  if (!acesso.ok && acesso.codigo === "NAO_AUTENTICADO")
    return <Navigate to="/entrar" search={{ voltarPara: caminho }} replace />;
  if (!acesso.ok)
    return (
      <main className="mx-auto w-full max-w-[1120px] px-5 md:px-10">
        <FalhaDaTela titulo="o painel da plataforma" falha={acesso} />
      </main>
    );
  if (acesso.valor.tipo === "outra")
    return <Navigate to={destinoDaConta(acesso.valor.papeis)} replace />;
  return (
    <EstruturaPlataforma
      perfil={acesso.valor.perfil}
      papeis={acesso.valor.papeis}
      cliente={cliente}
      telaCheia={editorDeAula}
    >
      <Outlet />
    </EstruturaPlataforma>
  );
}
