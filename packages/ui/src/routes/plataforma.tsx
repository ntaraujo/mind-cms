import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
} from "@tanstack/react-router";

import { chamar } from "@/contrato/erros";
import { destinoDaConta } from "@/lib/papeis";
import { comPrazo } from "@/lib/prazo";

export const Route = createFileRoute("/plataforma")({
  beforeLoad: async ({ context, location }) => {
    const sessao = await comPrazo(
      120_000,
      "Prazo de sessão excedido",
      (signal) =>
        chamar(context.cliente.identidade.sessaoAtual(undefined, { signal })),
    );
    if (!sessao.ok && sessao.codigo === "NAO_AUTENTICADO") {
      throw redirect({ to: "/entrar", search: { voltarPara: location.href } });
    }
    if (!sessao.ok) throw new Error(sessao.mensagem);
    if (!sessao.valor.papeis.includes("plataforma")) {
      throw redirect({ to: destinoDaConta(sessao.valor.papeis) });
    }
  },
  component: PainelPlataforma,
});

function PainelPlataforma() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col gap-8 px-5 py-8 md:px-10">
      <header className="flex flex-col gap-4">
        <p className="rotulo">Equipe da plataforma</p>
        <nav aria-label="Painel da plataforma">
          <ul className="flex flex-wrap gap-4 font-bold">
            <li>
              <Link to="/plataforma">Cursos</Link>
            </li>
            <li>
              <Link to="/plataforma" hash="documentos">
                Documentos
              </Link>
            </li>
            <li>
              <Link to="/plataforma/credenciamento">Credenciamento</Link>
            </li>
            <li>
              <Link to="/plataforma/empresas">Empresas</Link>
            </li>
            <li>
              <Link to="/plataforma/eventos">Eventos</Link>
            </li>
            <li>
              <Link to="/plataforma/qualidade">Qualidade do tutor</Link>
            </li>
            <li>
              <Link to="/plataforma/seguranca">Segurança e LGPD</Link>
            </li>
            <li>
              <Link to="/sala">QR da sala</Link>
            </li>
          </ul>
        </nav>
      </header>
      <main id="conteudo">
        <Outlet />
      </main>
    </div>
  );
}
