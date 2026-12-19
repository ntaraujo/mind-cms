import type { ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { DropdownMenu } from "radix-ui";
import { ChartNoAxesColumn, House, LibraryBig, LogOut } from "lucide-react";

import type { ClienteContrato, SessaoAtual } from "@mind/contrato";

import { cn } from "../lib/cn";

const itens = [
  { para: "/inicio", rotulo: "Início", Icone: House },
  { para: "/catalogo", rotulo: "Catálogo", Icone: LibraryBig },
  { para: "/progresso", rotulo: "Meu progresso", Icone: ChartNoAxesColumn },
] as const;

function Marca() {
  return (
    <Link
      to="/inicio"
      className="flex h-11 items-center gap-3 rounded-pilula pr-3 text-lg font-black tracking-[-0.03em]"
    >
      <span
        aria-hidden
        className="grid size-9 place-items-center rounded-quadro bg-dark"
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

function MenuDaConta({
  sessao,
  cliente,
}: {
  sessao: SessaoAtual;
  cliente: ClienteContrato;
}) {
  const router = useRouter();
  const sair = async () => {
    await cliente.identidade.sair();
    await router.navigate({ to: "/entrar" });
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="flex h-11 cursor-pointer items-center gap-3 rounded-pilula pl-1 pr-1 transition-colors hover:bg-cinza-100 md:pr-4"
        aria-label={`Conta de ${sessao.nome}`}
      >
        <span
          aria-hidden
          className="grid size-9 place-items-center rounded-redondo bg-dark text-sm font-bold text-light"
        >
          {iniciais(sessao.nome)}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-bold">{sessao.nome}</span>
          <span className="block text-xs text-cinza-300">
            {sessao.empresaNome}
          </span>
        </span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-56 rounded-quadro bg-light p-2 shadow-flutuante"
        >
          <div className="px-3 py-2">
            <p className="text-sm font-bold">{sessao.nome}</p>
            <p className="text-xs text-cinza-300">{sessao.email}</p>
          </div>
          <DropdownMenu.Item
            onSelect={sair}
            className="flex h-11 cursor-pointer items-center gap-3 rounded-pilula px-3 text-sm font-bold outline-none data-[highlighted]:bg-cinza-50"
          >
            <LogOut aria-hidden className="size-4" />
            Sair
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Lateral no computador, inferior no celular; mesma lista de destinos. */
export function EstruturaAluno({
  sessao,
  cliente,
  children,
}: {
  sessao: SessaoAtual;
  cliente: ClienteContrato;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pilula bg-dark px-5 py-3 font-bold text-light focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 px-5 py-4 md:flex">
        <div className="flex h-[72px] items-center">
          <Marca />
        </div>
        <nav aria-label="Principal">
          <ul className="flex flex-col gap-1">
            {itens.map(({ para, rotulo, Icone }) => (
              <li key={para}>
                <Link
                  to={para}
                  className="flex h-12 items-center gap-3 rounded-pilula px-4 font-bold text-cinza-300 transition-colors hover:bg-cinza-100 hover:text-dark data-[status=active]:bg-light data-[status=active]:text-dark"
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
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between gap-4 bg-cinza-50 px-5 md:justify-end md:px-10">
          <div className="md:hidden">
            <Marca />
          </div>
          <MenuDaConta sessao={sessao} cliente={cliente} />
        </header>
        <main
          id="conteudo"
          className="mx-auto w-full max-w-[1120px] flex-1 px-5 pt-2 pb-32 md:px-10 md:pb-16"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 bg-light pb-[env(safe-area-inset-bottom)] shadow-flutuante md:hidden"
      >
        <ul className="grid grid-cols-3">
          {itens.map(({ para, rotulo, Icone }) => (
            <li key={para}>
              <Link
                to={para}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-bold text-cinza-300",
                  "data-[status=active]:text-dark",
                )}
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "grid h-8 w-14 place-items-center rounded-pilula transition-colors",
                        isActive && "bg-coral-16",
                      )}
                    >
                      <Icone aria-hidden className="size-5" />
                    </span>
                    {rotulo}
                  </>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
