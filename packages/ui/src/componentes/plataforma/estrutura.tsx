import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookOpen,
  Building2,
  CalendarDays,
  FileText,
  GraduationCap,
  QrCode,
  ScanLine,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import type { ClienteContrato, Papel, Perfil } from "@mind/contrato";

import {
  colunasDaLateral,
  LateralDoComputador,
  Marca,
  MenuDaConta,
  type AtalhoDeArea,
} from "@/componentes/estrutura";
import { itemDaLateral, rotuloDaLateral } from "@/componentes/lateral";
import { cn } from "@/lib/utils";

type Destino =
  | "/plataforma"
  | "/plataforma/documentos"
  | "/plataforma/eventos"
  | "/plataforma/credenciamento"
  | "/sala"
  | "/plataforma/empresas"
  | "/plataforma/qualidade"
  | "/plataforma/seguranca";

interface Item {
  readonly para: Destino;
  readonly rotulo: string;
  readonly Icone: LucideIcon;
  /** O item fica marcado em qualquer tela que comece por um destes. */
  readonly ativoEm: readonly string[];
}

/** As telas da equipe da plataforma, na ordem de docs/telas.md, por assunto. */
const grupos: readonly {
  readonly titulo: string;
  readonly itens: readonly Item[];
}[] = [
  {
    titulo: "Conteúdo",
    itens: [
      {
        para: "/plataforma",
        rotulo: "Cursos e jornadas",
        Icone: BookOpen,
        ativoEm: ["/plataforma/cursos"],
      },
      {
        para: "/plataforma/documentos",
        rotulo: "Documentos de apoio",
        Icone: FileText,
        ativoEm: ["/plataforma/documentos"],
      },
    ],
  },
  {
    titulo: "Ao vivo",
    itens: [
      {
        para: "/plataforma/eventos",
        rotulo: "Eventos",
        Icone: CalendarDays,
        ativoEm: ["/plataforma/eventos"],
      },
      {
        para: "/plataforma/credenciamento",
        rotulo: "Credenciamento",
        Icone: ScanLine,
        ativoEm: ["/plataforma/credenciamento"],
      },
      {
        para: "/sala",
        rotulo: "QR da sala",
        Icone: QrCode,
        ativoEm: ["/sala"],
      },
    ],
  },
  {
    titulo: "Clientes",
    itens: [
      {
        para: "/plataforma/empresas",
        rotulo: "Empresas",
        Icone: Building2,
        ativoEm: ["/plataforma/empresas"],
      },
    ],
  },
  {
    titulo: "Tutor e dados",
    itens: [
      {
        para: "/plataforma/qualidade",
        rotulo: "Qualidade do tutor",
        Icone: Sparkles,
        ativoEm: ["/plataforma/qualidade"],
      },
      {
        para: "/plataforma/seguranca",
        rotulo: "Segurança e LGPD",
        Icone: ShieldCheck,
        ativoEm: ["/plataforma/seguranca"],
      },
    ],
  },
];

const todos = grupos.flatMap((grupo) => grupo.itens);

const estaAtivo = (item: Item, caminho: string) =>
  item.para === "/plataforma"
    ? caminho === "/plataforma" ||
      caminho === "/plataforma/" ||
      item.ativoEm.some((prefixo) => caminho.startsWith(prefixo))
    : item.ativoEm.some((prefixo) => caminho.startsWith(prefixo));

/**
 * Lateral recolhível no computador, como no painel da empresa; no celular, os
 * destinos ficam numa faixa que rola logo abaixo do cabeçalho.
 */
export function EstruturaPlataforma({
  perfil,
  papeis,
  cliente,
  telaCheia,
  children,
}: {
  perfil: Perfil;
  papeis: readonly Papel[];
  cliente: ClienteContrato;
  /** O editor de aula ocupa a largura toda, com a lateral recolhida. */
  telaCheia: boolean;
  children: ReactNode;
}) {
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const [erro, setErro] = useState<string | null>(null);
  const faixa = useRef<HTMLUListElement>(null);
  const atalhos: readonly AtalhoDeArea[] = papeis.includes("aluno")
    ? [{ para: "/inicio", rotulo: "Área do aluno", Icone: GraduationCap }]
    : [];

  // No celular a faixa rola: a tela atual fica à vista.
  useEffect(() => {
    const menu = faixa.current;
    if (menu === null) return;
    const observador = new ResizeObserver(() => {
      menu
        .querySelector('[aria-current="page"]')
        ?.scrollIntoView({ inline: "nearest", block: "nearest" });
    });
    observador.observe(menu);
    return () => observador.disconnect();
  }, [caminho]);

  return (
    <div
      className={cn(
        "min-h-dvh md:grid md:grid-cols-[var(--lateral)_minmax(0,1fr)]",
        colunasDaLateral(!telaCheia, "larga"),
      )}
    >
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pilula bg-primary px-5 py-3 font-bold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      <LateralDoComputador aberta={!telaCheia} largura="larga">
        <Marca para="/plataforma" naLateral />
        <nav aria-label="Painel da plataforma" className="flex flex-col gap-5">
          {grupos.map((grupo) => (
            <div key={grupo.titulo} className="flex flex-col gap-1">
              <p
                className={cn(
                  rotuloDaLateral,
                  "px-[18px] pb-1 text-xs font-bold tracking-[.04em] text-muted-foreground uppercase",
                )}
              >
                {grupo.titulo}
              </p>
              <ul className="flex flex-col gap-1">
                {grupo.itens.map((item) => {
                  const ativo = estaAtivo(item, caminho);
                  return (
                    <li key={item.para}>
                      <Link
                        to={item.para}
                        activeOptions={{ exact: true }}
                        aria-current={ativo ? "page" : undefined}
                        className={cn(
                          itemDaLateral,
                          "h-11",
                          ativo && "bg-card text-foreground",
                        )}
                      >
                        <item.Icone aria-hidden className="size-5 shrink-0" />
                        <span className={rotuloDaLateral}>{item.rotulo}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mt-auto flex flex-col">
          <MenuDaConta
            sessao={perfil}
            cliente={cliente}
            atalhos={atalhos}
            aoFalhar={setErro}
            posicao="lateral"
          />
        </div>
      </LateralDoComputador>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 bg-background md:hidden">
          <div className="flex h-[72px] items-center justify-between gap-4 px-5">
            <Marca para="/plataforma" naLateral={false} />
            <MenuDaConta
              sessao={perfil}
              cliente={cliente}
              atalhos={atalhos}
              aoFalhar={setErro}
              posicao="topo"
            />
          </div>
          <nav aria-label="Painel da plataforma">
            <ul
              ref={faixa}
              className="flex scroll-px-5 gap-2 overflow-x-auto px-5 pb-3"
            >
              {todos.map((item) => {
                const ativo = estaAtivo(item, caminho);
                return (
                  <li key={item.para} className="shrink-0">
                    <Link
                      to={item.para}
                      activeOptions={{ exact: true }}
                      aria-current={ativo ? "page" : undefined}
                      onFocus={(evento) =>
                        evento.currentTarget.scrollIntoView({
                          inline: "nearest",
                          block: "nearest",
                        })
                      }
                      className={cn(
                        "flex h-11 items-center gap-2 rounded-pilula px-4 text-sm font-bold text-muted-foreground",
                        ativo && "bg-card text-foreground",
                      )}
                    >
                      <item.Icone aria-hidden className="size-4" />
                      {item.rotulo}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </header>
        {erro === null ? null : (
          <p
            role="alert"
            className="mx-5 mt-4 rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold md:mx-10"
          >
            {erro}
          </p>
        )}
        <main
          id="conteudo"
          className={cn(
            "mx-auto w-full flex-1 px-5 pt-2 pb-16 md:px-10 md:pt-8",
            telaCheia ? "max-w-[1440px]" : "max-w-[1200px]",
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
