import { useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  Building2,
  ChartNoAxesColumn,
  House,
  LibraryBig,
  LogOut,
  type LucideIcon,
} from "lucide-react";

import type { ClienteContrato, Papel, Perfil } from "@mind/contrato";

import { Avatar, AvatarFallback } from "@/componentes/ui/avatar";
import { Button } from "@/componentes/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/componentes/ui/dropdown-menu";
import { chamar } from "@/contrato/erros";
import { cn } from "@/lib/utils";

/** Cada destino fica ativo também nas telas que nascem dele. */
const itens = [
  { para: "/inicio", rotulo: "Início", Icone: House, prefixos: ["/inicio"] },
  {
    para: "/catalogo",
    rotulo: "Catálogo",
    Icone: LibraryBig,
    prefixos: ["/catalogo", "/jornadas", "/cursos", "/aulas"],
  },
  {
    para: "/progresso",
    rotulo: "Meu progresso",
    Icone: ChartNoAxesColumn,
    prefixos: ["/progresso"],
  },
] as const;

/** A marca leva ao começo da área em que a pessoa está. */
export function Marca({ para }: { para: "/inicio" | "/admin" }) {
  return (
    <Link
      to={para}
      className="flex h-11 items-center gap-3 rounded-pilula pr-3 text-lg font-black tracking-[-0.03em]"
    >
      <span
        aria-hidden
        className="grid size-9 place-items-center rounded-quadro bg-primary"
      >
        <span className="size-3 rounded-redondo bg-coral" />
      </span>
      Trilhas
    </Link>
  );
}

const iniciais = (nome: string) =>
  nome
    .split(" ")
    .filter((parte) => parte.length > 0)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join("");

/** Atalho para a outra área a que a sessão tem acesso, ou nenhum. */
export interface AtalhoDeArea {
  readonly para: "/inicio" | "/admin";
  readonly rotulo: string;
  readonly Icone: LucideIcon;
}

export function MenuDaConta({
  sessao,
  cliente,
  atalho,
  aoFalhar,
}: {
  sessao: Perfil;
  cliente: ClienteContrato;
  atalho: AtalhoDeArea | null;
  aoFalhar: (mensagem: string) => void;
}) {
  const router = useRouter();
  const sair = async () => {
    const resultado = await chamar(cliente.identidade.sair());
    if (!resultado.ok) {
      aoFalhar(`Não conseguimos sair: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({ to: "/entrar" });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-11 gap-3 px-1 md:pr-4"
          aria-label={`Conta de ${sessao.nome}`}
        >
          <Avatar>
            <AvatarFallback>{iniciais(sessao.nome)}</AvatarFallback>
          </Avatar>
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-sm font-bold">{sessao.nome}</span>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <span className="block text-sm font-bold">{sessao.nome}</span>
          <span className="block text-xs text-muted-foreground">
            {sessao.email}
          </span>
        </DropdownMenuLabel>
        {atalho === null ? null : (
          <DropdownMenuItem asChild>
            <Link to={atalho.para}>
              <atalho.Icone aria-hidden />
              {atalho.rotulo}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => void sair()}>
          <LogOut aria-hidden />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Lateral no computador, inferior no celular; mesma lista de destinos. */
export function EstruturaAluno({
  sessao,
  papeis,
  cliente,
  children,
}: {
  sessao: Perfil;
  papeis: readonly Papel[];
  cliente: ClienteContrato;
  children: ReactNode;
}) {
  const atalho: AtalhoDeArea | null = papeis.includes("admin")
    ? { para: "/admin", rotulo: "Painel da empresa", Icone: Building2 }
    : null;
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const [erro, setErro] = useState<string | null>(null);
  const ativo = (prefixos: readonly string[]) =>
    prefixos.some((prefixo) => caminho.startsWith(prefixo));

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
          <Marca para="/inicio" />
        </div>
        <nav aria-label="Principal">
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
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between gap-4 bg-background px-5 md:justify-end md:px-10">
          <div className="md:hidden">
            <Marca para="/inicio" />
          </div>
          <MenuDaConta
            sessao={sessao}
            cliente={cliente}
            atalho={atalho}
            aoFalhar={setErro}
          />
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
          className="mx-auto w-full max-w-[1120px] flex-1 px-5 pt-2 pb-32 md:px-10 md:pb-16"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 bg-card pb-[env(safe-area-inset-bottom)] shadow-flutuante md:hidden"
      >
        <ul className="grid grid-cols-3">
          {itens.map(({ para, rotulo, Icone, prefixos }) => (
            <li key={para}>
              <Link
                to={para}
                aria-current={ativo(prefixos) ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-bold text-muted-foreground",
                  ativo(prefixos) && "text-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-14 place-items-center rounded-pilula transition-colors",
                    ativo(prefixos) && "bg-coral-16",
                  )}
                >
                  <Icone aria-hidden className="size-5" />
                </span>
                {rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
