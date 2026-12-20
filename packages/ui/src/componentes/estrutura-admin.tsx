import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { GraduationCap, LayoutDashboard } from "lucide-react";

import type { ClienteContrato, Papel, Perfil } from "@mind/contrato";

import { Marca, MenuDaConta, type AtalhoDeArea } from "@/componentes/estrutura";
import { cn } from "@/lib/utils";

/**
 * Destinos do painel. Cada tela entra aqui quando a rota dela existe no
 * contrato; nenhum destino aponta para uma tela que ainda não está pronta.
 */
const itens = [
  {
    para: "/admin",
    rotulo: "Dashboard",
    Icone: LayoutDashboard,
    prefixos: ["/admin/dashboard"],
  },
] as const;

/**
 * Lateral no computador; no celular, os destinos ficam numa faixa logo abaixo
 * do cabeçalho, porque o painel tem mais destinos do que cabem embaixo.
 */
export function EstruturaAdmin({
  perfil,
  papeis,
  nomeEmpresa,
  cliente,
  children,
}: {
  perfil: Perfil;
  papeis: readonly Papel[];
  nomeEmpresa: string;
  cliente: ClienteContrato;
  children: ReactNode;
}) {
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const [erro, setErro] = useState<string | null>(null);
  const ativo = (prefixos: readonly string[]) =>
    prefixos.some((prefixo) => caminho.startsWith(prefixo));
  const atalhos: readonly AtalhoDeArea[] = papeis.includes("aluno")
    ? [{ para: "/inicio", rotulo: "Área do aluno", Icone: GraduationCap }]
    : [];

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pilula bg-primary px-5 py-3 font-bold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 px-5 py-4 md:flex">
        <div className="flex h-[72px] items-center">
          <Marca para="/admin" />
        </div>
        <div className="flex flex-col gap-1 px-4">
          <p className="rotulo">Painel da empresa</p>
          <p className="font-bold">{nomeEmpresa}</p>
        </div>
        <nav aria-label="Painel">
          <ul className="flex flex-col gap-1">
            {itens.map(({ para, rotulo, Icone, prefixos }) => (
              <li key={para}>
                <Link
                  to={para}
                  aria-current={ativo(prefixos) ? "page" : undefined}
                  className={cn(
                    "flex h-12 items-center gap-3 rounded-pilula px-4 font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    ativo(prefixos) && "bg-card text-foreground",
                  )}
                >
                  <Icone aria-hidden className="size-5" />
                  {rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 bg-background">
          <div className="flex h-[72px] items-center justify-between gap-4 px-5 md:justify-end md:px-10">
            <div className="flex min-w-0 items-center gap-3 md:hidden">
              <Marca para="/admin" />
            </div>
            <MenuDaConta
              sessao={perfil}
              cliente={cliente}
              atalhos={atalhos}
              aoFalhar={setErro}
            />
          </div>
          <nav aria-label="Painel" className="md:hidden">
            <p className="px-5 pb-2 text-sm font-bold text-muted-foreground">
              {nomeEmpresa}
            </p>
            <ul className="flex gap-2 overflow-x-auto px-5 pb-3">
              {itens.map(({ para, rotulo, Icone, prefixos }) => (
                <li key={para} className="shrink-0">
                  <Link
                    to={para}
                    aria-current={ativo(prefixos) ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-pilula px-4 text-sm font-bold text-muted-foreground",
                      ativo(prefixos) && "bg-card text-foreground",
                    )}
                  >
                    <Icone aria-hidden className="size-4" />
                    {rotulo}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </header>
        {erro === null ? null : (
          <p
            role="alert"
            className="mx-5 rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold md:mx-10"
          >
            {erro}
          </p>
        )}
        <main
          id="conteudo"
          className="mx-auto w-full max-w-[1200px] flex-1 px-5 pt-2 pb-16 md:px-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
