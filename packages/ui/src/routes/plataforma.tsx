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
import { conferirSessaoPlataforma } from "@/lib/sessao-plataforma";

/**
 * Toda tela da equipe da plataforma passa por aqui. O servidor diz quem é a
 * sessão; quem não entrou vai para a entrada, e quem não é da plataforma vai
 * para a própria área. A decisão é um valor, sem exceção lançada.
 */
export const Route = createFileRoute("/plataforma")({
  beforeLoad: ({ context: { cliente } }) => conferirSessaoPlataforma(cliente),
  // O nome e o e-mail do menu: lidos ao entrar na área, não a cada
  // navegação entre as telas dela. "Tentar de novo" invalida e lê de novo.
  loader: async ({ context: { cliente, acesso } }) =>
    acesso.ok && acesso.valor.tipo === "plataforma"
      ? executar((signal) => cliente.identidade.perfil(undefined, { signal }))
      : null,
  shouldReload: false,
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
  const perfil = Route.useLoaderData();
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
  if (perfil === null)
    return (
      <main className="mx-auto w-full max-w-[1120px] px-5 md:px-10">
        <FalhaDaTela
          titulo="o painel da plataforma"
          falha={{
            ok: false,
            codigo: "FALHA",
            mensagem: "O perfil da equipe não foi lido para esta sessão.",
          }}
        />
      </main>
    );
  if (!perfil.ok)
    return (
      <main className="mx-auto w-full max-w-[1120px] px-5 md:px-10">
        <FalhaDaTela titulo="o painel da plataforma" falha={perfil} />
      </main>
    );
  return (
    <EstruturaPlataforma
      perfil={perfil.valor}
      papeis={acesso.valor.sessao.papeis}
      cliente={cliente}
      telaCheia={editorDeAula}
    >
      <Outlet />
    </EstruturaPlataforma>
  );
}
