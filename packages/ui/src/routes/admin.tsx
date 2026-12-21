import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import { CascaCarregando, EsqueletoPainel } from "../componentes/esqueletos";
import { TelaErro } from "../componentes/estados";
import { EstruturaAdmin } from "../componentes/estrutura-admin";
import { Button } from "@/componentes/ui/button";
import { chamar } from "../contrato/erros";

/** A sessão existe, mas o servidor recusou o painel para ela. */
class SemAcessoAoPainel extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "SemAcessoAoPainel";
  }
}

/**
 * Toda tela do painel passa por aqui. Quem decide o acesso é o servidor: a
 * empresa própria só volta para quem é admin dela.
 */
export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ context, location }) => {
    const sessao = await chamar(context.cliente.identidade.sessaoAtual());
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!sessao.ok) throw new Error(sessao.mensagem);
    const empresa = await chamar(context.cliente.empresas.propria());
    if (!empresa.ok && empresa.codigo === "SEM_PERMISSAO") {
      throw new SemAcessoAoPainel(empresa.mensagem);
    }
    if (!empresa.ok) throw new Error(empresa.mensagem);
    const perfil = await context.cliente.identidade.perfil();
    return { sessao: sessao.valor, perfil, empresa: empresa.valor };
  },
  pendingComponent: () => (
    <CascaCarregando larguraMaxima="painel">
      <EsqueletoPainel />
    </CascaCarregando>
  ),
  errorComponent: ErroDoPainel,
  component: LayoutAdmin,
});

function ErroDoPainel(props: ErrorComponentProps) {
  if (!(props.error instanceof SemAcessoAoPainel))
    return <TelaErro {...props} />;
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
  const { perfil, sessao, empresa, cliente } = Route.useRouteContext();
  return (
    <EstruturaAdmin
      perfil={perfil}
      papeis={sessao.papeis}
      nomeEmpresa={empresa.nome}
      cliente={cliente}
    >
      <Outlet />
    </EstruturaAdmin>
  );
}
