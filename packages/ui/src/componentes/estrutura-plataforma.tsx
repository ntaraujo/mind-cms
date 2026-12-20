import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  BookOpen,
  Building2,
  CalendarDays,
  FileText,
  Gauge,
  LogOut,
  QrCode,
  ScanLine,
  ShieldCheck,
} from "lucide-react";

import type { ClienteContrato, Perfil } from "@mind/contrato";

import { Button } from "@/componentes/ui/button";
import { chamar } from "@/contrato/erros";
import { cn } from "@/lib/utils";

/**
 * As telas da equipe da plataforma que já têm contrato. O QR da sala fica em
 * tela cheia, sem o menu, porque fica aberto num aparelho dentro da sala.
 */
const itens = [
  {
    para: "/plataforma/cursos",
    rotulo: "Cursos e jornadas",
    Icone: BookOpen,
    prefixo: "/plataforma/cursos",
  },
  {
    para: "/plataforma/documentos",
    rotulo: "Documentos de apoio",
    Icone: FileText,
    prefixo: "/plataforma/documentos",
  },
  {
    para: "/plataforma/eventos",
    rotulo: "Eventos",
    Icone: CalendarDays,
    prefixo: "/plataforma/eventos",
  },
  {
    para: "/plataforma/credenciamento",
    rotulo: "Credenciamento",
    Icone: ScanLine,
    prefixo: "/plataforma/credenciamento",
  },
  { para: "/sala", rotulo: "QR da sala", Icone: QrCode, prefixo: "/sala" },
  {
    para: "/plataforma/empresas",
    rotulo: "Empresas",
    Icone: Building2,
    prefixo: "/plataforma/empresas",
  },
  {
    para: "/plataforma/qualidade",
    rotulo: "Qualidade do tutor",
    Icone: Gauge,
    prefixo: "/plataforma/qualidade",
  },
  {
    para: "/plataforma/seguranca",
    rotulo: "Segurança e LGPD",
    Icone: ShieldCheck,
    prefixo: "/plataforma/seguranca",
  },
] as const;

function Marca() {
  return (
    <Link
      to="/plataforma"
      className="flex h-11 items-center gap-3 rounded-pilula pr-3 text-lg font-black tracking-[-0.03em]"
    >
      <span
        aria-hidden
        className="grid size-9 place-items-center rounded-quadro bg-primary"
      >
        <span className="size-3 rounded-redondo bg-coral" />
      </span>
      <span className="flex flex-col leading-none">
        Trilhas
        <span className="text-xs font-bold tracking-normal text-muted-foreground">
          Plataforma
        </span>
      </span>
    </Link>
  );
}

/** Menu lateral no computador; no celular, uma faixa de abas que rola. */
export function EstruturaPlataforma({
  perfil,
  cliente,
  children,
}: {
  perfil: Perfil;
  cliente: ClienteContrato;
  children: ReactNode;
}) {
  const router = useRouter();
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const [erro, setErro] = useState<string | null>(null);
  const ativo = (prefixo: string) => caminho.startsWith(prefixo);
  const abas = useRef<HTMLElement>(null);

  // No celular a faixa de abas rola: a aba da tela atual fica à vista.
  useEffect(() => {
    abas.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [caminho]);

  const sair = async () => {
    const resultado = await chamar(cliente.identidade.sair());
    if (!resultado.ok) {
      setErro(`Não conseguimos sair: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({ to: "/entrar" });
  };

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[288px_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pilula bg-primary px-5 py-3 font-bold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 px-5 py-4 md:flex">
        <div className="flex h-[72px] items-center">
          <Marca />
        </div>
        <nav aria-label="Painel da plataforma">
          <ul className="flex flex-col gap-1">
            {itens.map(({ para, rotulo, Icone, prefixo }) => (
              <li key={para}>
                <Link
                  to={para}
                  aria-current={ativo(prefixo) ? "page" : undefined}
                  className={cn(
                    "flex h-12 items-center gap-3 rounded-pilula px-4 font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    ativo(prefixo) && "bg-card text-foreground",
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
        <header className="sticky top-0 z-30 flex flex-col bg-background">
          <div className="flex h-[72px] items-center justify-between gap-4 px-5 md:justify-end md:px-10">
            <div className="md:hidden">
              <Marca />
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-right leading-tight sm:block">
                <span className="block text-sm font-bold">{perfil.nome}</span>
                <span className="block text-xs text-muted-foreground">
                  {perfil.email}
                </span>
              </span>
              <Button variant="outline" onClick={() => void sair()}>
                <LogOut aria-hidden />
                Sair
              </Button>
            </div>
          </div>
          <nav
            ref={abas}
            aria-label="Painel da plataforma"
            className="scroll-px-5 overflow-x-auto px-5 pt-2 pb-3 md:hidden"
          >
            <ul className="flex w-max gap-2">
              {itens.map(({ para, rotulo, Icone, prefixo }) => (
                <li key={para}>
                  <Link
                    to={para}
                    aria-current={ativo(prefixo) ? "page" : undefined}
                    onFocus={(evento) =>
                      evento.currentTarget.scrollIntoView({
                        inline: "nearest",
                        block: "nearest",
                      })
                    }
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-pilula px-4 text-sm font-bold text-muted-foreground",
                      ativo(prefixo) && "bg-card text-foreground",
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
          className="mx-auto w-full max-w-[1120px] flex-1 px-5 pt-2 pb-16 md:px-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

/** Rótulo, título e uma frase: o topo de toda tela do painel. */
export function CabecalhoTela({
  rotulo = "Equipe da plataforma",
  titulo,
  children,
  acao,
}: {
  rotulo?: string | undefined;
  titulo: string;
  children: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 py-6">
      <div className="flex flex-col gap-2">
        <p className="rotulo">{rotulo}</p>
        <h1 className="text-titulo-2 md:text-titulo-1">{titulo}</h1>
        <p className="leitura text-muted-foreground">{children}</p>
      </div>
      {acao}
    </header>
  );
}

/** Seleção nativa com o mesmo desenho do campo de texto. */
export const classeSelecao =
  "h-12 w-full min-w-0 rounded-pilula border border-input bg-card px-5 text-base text-foreground transition-colors hover:border-foreground focus-visible:border-ring aria-invalid:border-destructive disabled:opacity-50";
