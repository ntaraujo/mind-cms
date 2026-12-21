import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  Users,
  Webhook,
} from "lucide-react";

import type { ClienteContrato, Papel, Perfil } from "@mind/contrato";

import {
  BotaoRecolherLateral,
  Marca,
  MenuDaConta,
  useLateralRecolhida,
  type AtalhoDeArea,
} from "@/componentes/estrutura";
import { recortePadrao } from "@/lib/periodo-painel";
import { cn } from "@/lib/utils";

/** Destinos do painel, na ordem de docs/telas.md. Ver como aluno nasce de cada aluno. */
const itens = [
  {
    destino: "dashboard",
    rotulo: "Dashboard",
    Icone: LayoutDashboard,
    prefixos: ["/admin/dashboard"],
  },
  {
    destino: "alunos",
    rotulo: "Alunos",
    Icone: Users,
    prefixos: ["/admin/alunos"],
  },
  {
    destino: "atribuicoes",
    rotulo: "Atribuições",
    Icone: ListChecks,
    prefixos: ["/admin/atribuicoes"],
  },
  {
    destino: "bem-estar",
    rotulo: "Bem-estar",
    Icone: HeartPulse,
    prefixos: ["/admin/bem-estar"],
  },
  {
    destino: "integracoes",
    rotulo: "Integrações",
    Icone: Webhook,
    prefixos: ["/admin/integracoes"],
  },
] as const;

type DestinoPainel = (typeof itens)[number]["destino"];

/** Cada destino abre no recorte com que a tela começa. */
function LinkDoDestino({
  destino,
  ativo,
  className,
  children,
}: {
  destino: DestinoPainel;
  ativo: boolean;
  className: string;
  children: ReactNode;
}) {
  const comum = {
    className,
    "aria-current": ativo ? ("page" as const) : undefined,
  };
  switch (destino) {
    case "dashboard":
      return (
        <Link to="/admin/dashboard" search={recortePadrao} {...comum}>
          {children}
        </Link>
      );
    case "alunos":
      return (
        <Link to="/admin/alunos" {...comum}>
          {children}
        </Link>
      );
    case "atribuicoes":
      return (
        <Link to="/admin/atribuicoes" {...comum}>
          {children}
        </Link>
      );
    case "bem-estar":
      return (
        <Link to="/admin/bem-estar" search={recortePadrao} {...comum}>
          {children}
        </Link>
      );
    case "integracoes":
      return (
        <Link to="/admin/integracoes" {...comum}>
          {children}
        </Link>
      );
  }
}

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

  const { recolhida, alternar } = useLateralRecolhida();

  return (
    <div
      className={cn(
        "min-h-dvh md:grid",
        recolhida
          ? "md:grid-cols-[88px_minmax(0,1fr)]"
          : "md:grid-cols-[248px_minmax(0,1fr)]",
      )}
    >
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pilula bg-primary px-5 py-3 font-bold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      <aside
        className={cn(
          "sticky top-0 hidden h-dvh flex-col gap-8 py-4 md:flex",
          recolhida ? "items-center px-3" : "px-5",
        )}
      >
        <div
          className={cn(
            "flex items-center gap-2",
            recolhida ? "flex-col" : "h-[72px] justify-between",
          )}
        >
          <Marca para="/admin" compacta={recolhida} />
          <BotaoRecolherLateral recolhida={recolhida} alternar={alternar} />
        </div>
        {recolhida ? null : (
          <div className="flex flex-col gap-1 px-4">
            <p className="rotulo">Painel da empresa</p>
            <p className="font-bold">{nomeEmpresa}</p>
          </div>
        )}
        <nav aria-label="Painel">
          <ul className="flex flex-col gap-1">
            {itens.map(({ destino, rotulo, Icone, prefixos }) => (
              <li key={destino} title={recolhida ? rotulo : undefined}>
                <LinkDoDestino
                  destino={destino}
                  ativo={ativo(prefixos)}
                  className={cn(
                    "flex h-12 items-center gap-3 rounded-pilula font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    recolhida ? "w-12 justify-center" : "px-4",
                    ativo(prefixos) && "bg-card text-foreground",
                  )}
                >
                  <Icone aria-hidden className="size-5 shrink-0" />
                  <span className={recolhida ? "sr-only" : undefined}>
                    {rotulo}
                  </span>
                </LinkDoDestino>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto flex flex-col">
          <MenuDaConta
            sessao={perfil}
            cliente={cliente}
            atalhos={atalhos}
            aoFalhar={setErro}
            posicao={recolhida ? "lateral-recolhida" : "lateral-aberta"}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 bg-background md:hidden">
          <div className="flex h-[72px] items-center justify-between gap-4 px-5">
            <div className="flex min-w-0 items-center gap-3">
              <Marca para="/admin" compacta={false} />
            </div>
            <MenuDaConta
              sessao={perfil}
              cliente={cliente}
              atalhos={atalhos}
              aoFalhar={setErro}
              posicao="topo"
            />
          </div>
          <nav aria-label="Painel">
            <p className="px-5 pb-2 text-sm font-bold text-muted-foreground">
              {nomeEmpresa}
            </p>
            <ul className="flex gap-2 overflow-x-auto px-5 pb-3">
              {itens.map(({ destino, rotulo, Icone, prefixos }) => (
                <li key={destino} className="shrink-0">
                  <LinkDoDestino
                    destino={destino}
                    ativo={ativo(prefixos)}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-pilula px-4 text-sm font-bold text-muted-foreground",
                      ativo(prefixos) && "bg-card text-foreground",
                    )}
                  >
                    <Icone aria-hidden className="size-4" />
                    {rotulo}
                  </LinkDoDestino>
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
          className="mx-auto w-full max-w-[1200px] flex-1 px-5 pt-2 pb-16 md:px-10 md:pt-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
