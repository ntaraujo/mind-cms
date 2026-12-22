import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
} from "@tanstack/react-router";

import { CascaCarregando, EsqueletoPainel } from "../componentes/esqueletos";
import { TelaErro } from "../componentes/estados";
import { EstruturaAdmin } from "../componentes/estrutura-admin";
import { Button } from "@/componentes/ui/button";
import { chamar } from "../contrato/erros";

/**
 * Toda tela do painel passa por aqui. Quem decide o acesso é o servidor: a
 * empresa própria só volta para quem é admin dela. A recusa e qualquer outra
 * falha chegam como valor em `acesso`, e o layout as mostra no lugar do
 * conteúdo.
 */
export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ context, location }) => {
    const sessao = await chamar(context.cliente.identidade.sessaoAtual());
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!sessao.ok) {
      return {
        acesso: { ok: false, semAcesso: false, erro: sessao.erro },
      } as const;
    }
    const empresa = await chamar(context.cliente.empresas.propria());
    if (!empresa.ok) {
      return {
        acesso: {
          ok: false,
          semAcesso: empresa.codigo === "SEM_PERMISSAO",
          erro: empresa.erro,
        },
      } as const;
    }
    return {
      acesso: { ok: true, sessao: sessao.valor, empresa: empresa.valor },
    } as const;
  },
  // O nome e o e-mail do menu: lidos ao entrar no painel, não a cada
  // navegação entre as telas dele. "Tentar de novo" invalida e lê de novo.
  loader: ({ context: { cliente, acesso } }) =>
    acesso.ok ? chamar(cliente.identidade.perfil()) : null,
  shouldReload: false,
  pendingComponent: () => (
    <CascaCarregando larguraMaxima="painel">
      <EsqueletoPainel />
    </CascaCarregando>
  ),
  component: LayoutAdmin,
});

/** A sessão existe, mas o servidor recusou o painel para ela. */
function SemAcessoAoPainel() {
  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-5 py-12 md:px-10 md:py-20">
      <p className="rotulo">Painel da empresa</p>
      <h1 className="text-titulo-2">Esta área é dos administradores.</h1>
      <p className="leitura text-muted-foreground">
        Sua conta não administra a empresa. Se você precisa acompanhar os
        números da equipe, peça acesso a quem administra a conta da empresa.
      </p>
      <div>
        <Button asChild>
          <Link to="/inicio">Ir para o início</Link>
        </Button>
      </div>
    </main>
  );
}

function LayoutAdmin() {
  const { acesso, cliente } = Route.useRouteContext();
  const perfil = Route.useLoaderData();
  if (!acesso.ok) {
    return acesso.semAcesso ? (
      <SemAcessoAoPainel />
    ) : (
      <TelaErro error={acesso.erro} />
    );
  }
  if (perfil === null)
    return (
      <TelaErro
        error={new Error("O perfil do painel não foi lido para esta sessão.")}
      />
    );
  if (!perfil.ok) return <TelaErro error={perfil.erro} />;
  const { sessao, empresa } = acesso;
  return (
    <EstruturaAdmin
      perfil={perfil.valor}
      papeis={sessao.papeis}
      nomeEmpresa={empresa.nome}
      cliente={cliente}
    >
      <Outlet />
    </EstruturaAdmin>
  );
}
