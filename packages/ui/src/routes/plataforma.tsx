import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
} from "@tanstack/react-router";

import { useState } from "react";
import { GraduationCap } from "lucide-react";

import type { Perfil, SessaoAtual } from "@mind/contrato";

import { TelaErro } from "@/componentes/estados";
import { MenuDaConta, type AtalhoDeArea } from "@/componentes/estrutura";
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
    if (!sessao.ok)
      return { acesso: { ok: false, erro: sessao.erro } } as const;
    if (!sessao.valor.papeis.includes("plataforma")) {
      throw redirect({ to: destinoDaConta(sessao.valor.papeis) });
    }
    const perfil = await chamar(context.cliente.identidade.perfil());
    if (!perfil.ok)
      return { acesso: { ok: false, erro: perfil.erro } } as const;
    return {
      acesso: { ok: true, sessao: sessao.valor, perfil: perfil.valor },
    } as const;
  },
  component: PainelPlataforma,
});

/** A falha da sessão aparece no lugar do painel, com a causa. */
function PainelPlataforma() {
  const { acesso } = Route.useRouteContext();
  if (!acesso.ok) return <TelaErro error={acesso.erro} />;
  return <Painel sessao={acesso.sessao} perfil={acesso.perfil} />;
}

function Painel({ sessao, perfil }: { sessao: SessaoAtual; perfil: Perfil }) {
  const { cliente } = Route.useRouteContext();
  const [erro, setErro] = useState<string | null>(null);
  // Quem também estuda chega ao app do aluno pelo menu da conta, e todos
  // saem por ele, como no painel da empresa.
  const atalhos: readonly AtalhoDeArea[] = sessao.papeis.includes("aluno")
    ? [{ para: "/inicio", rotulo: "Área do aluno", Icone: GraduationCap }]
    : [];
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col gap-8 px-5 py-8 md:px-10">
      <header className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <p className="rotulo">Equipe da plataforma</p>
          <MenuDaConta
            sessao={perfil}
            cliente={cliente}
            atalhos={atalhos}
            aoFalhar={setErro}
            posicao="topo"
          />
        </div>
        {erro === null ? null : (
          <p
            role="alert"
            className="rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold"
          >
            {erro}
          </p>
        )}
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
