import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  Building2,
  CalendarDays,
  ChartNoAxesColumn,
  House,
  LibraryBig,
  LogOut,
  type LucideIcon,
  MessageCircleQuestion,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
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
import { SinoNotificacoes } from "@/componentes/notificacoes";
import { TutorFlutuante } from "@/componentes/tutor-flutuante";
import { chamar } from "@/contrato/erros";
import { cn } from "@/lib/utils";

/**
 * Cada destino fica ativo também nas telas que nascem dele. O tutor sai da
 * lateral do computador, onde ele abre em painel pelo botão flutuante, e fica
 * na barra do celular.
 */
const itens = [
  {
    para: "/inicio",
    rotulo: "Início",
    Icone: House,
    prefixos: ["/inicio"],
    noComputador: true,
  },
  {
    para: "/catalogo",
    rotulo: "Catálogo",
    Icone: LibraryBig,
    prefixos: ["/catalogo", "/jornadas", "/cursos", "/aulas"],
    noComputador: true,
  },
  {
    para: "/tutor",
    rotulo: "Tutor",
    Icone: MessageCircleQuestion,
    prefixos: ["/tutor"],
    noComputador: false,
  },
  {
    para: "/eventos",
    rotulo: "Encontros",
    Icone: CalendarDays,
    prefixos: ["/eventos"],
    noComputador: true,
  },
  {
    para: "/progresso",
    rotulo: "Progresso",
    Icone: ChartNoAxesColumn,
    prefixos: ["/progresso"],
    noComputador: true,
  },
] as const;

/** A marca leva ao começo da área em que a pessoa está. */
export function Marca({
  para,
  compacta,
}: {
  para: "/inicio" | "/admin";
  /** Na lateral recolhida, só o símbolo; o nome fica para o leitor de tela. */
  compacta: boolean;
}) {
  return (
    <Link
      to={para}
      className="flex h-11 items-center gap-3 rounded-pilula pr-3 text-lg font-black tracking-[-0.03em]"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-quadro bg-primary"
      >
        <span className="size-3 rounded-redondo bg-coral" />
      </span>
      <span className={compacta ? "sr-only" : undefined}>Trilhas</span>
    </Link>
  );
}

const CHAVE_LATERAL = "trilhas:lateral-recolhida";

/**
 * A lateral do computador recolhe para só os ícones. A escolha fica guardada
 * no aparelho; na aula, a lateral começa recolhida para dar lugar ao sumário
 * do curso, e abrir ali vale só para aquela visita.
 */
export const useLateralRecolhida = () => {
  const naAula = useRouterState({
    select: (estado) => estado.location.pathname.startsWith("/aulas/"),
  });
  const [preferencia, setPreferencia] = useState(false);
  const [abertaNaAula, setAbertaNaAula] = useState(false);
  useEffect(() => {
    setPreferencia(window.localStorage.getItem(CHAVE_LATERAL) === "sim");
  }, []);
  useEffect(() => {
    if (!naAula) setAbertaNaAula(false);
  }, [naAula]);
  const recolhida = naAula ? !abertaNaAula : preferencia;
  const alternar = () => {
    if (naAula) {
      setAbertaNaAula((aberta) => !aberta);
      return;
    }
    const proxima = !preferencia;
    setPreferencia(proxima);
    window.localStorage.setItem(CHAVE_LATERAL, proxima ? "sim" : "nao");
  };
  return { recolhida, alternar };
};

export function BotaoRecolherLateral({
  recolhida,
  alternar,
}: {
  recolhida: boolean;
  alternar: () => void;
}) {
  const rotulo = recolhida ? "Expandir o menu" : "Recolher o menu";
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={alternar}
      aria-label={rotulo}
      aria-expanded={!recolhida}
      title={rotulo}
      className="shrink-0 text-muted-foreground"
    >
      {recolhida ? (
        <PanelLeftOpen aria-hidden />
      ) : (
        <PanelLeftClose aria-hidden />
      )}
    </Button>
  );
}

const iniciais = (nome: string) =>
  nome
    .split(" ")
    .filter((parte) => parte.length > 0)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join("");

/** Um destino do menu da conta: outra área da sessão ou uma tela da conta. */
export interface AtalhoDeArea {
  readonly para: "/inicio" | "/admin" | "/privacidade";
  readonly rotulo: string;
  readonly Icone: LucideIcon;
}

export function MenuDaConta({
  sessao,
  cliente,
  atalhos,
  aoFalhar,
  posicao,
}: {
  sessao: Perfil;
  cliente: ClienteContrato;
  atalhos: readonly AtalhoDeArea[];
  aoFalhar: (mensagem: string) => void;
  /**
   * `topo` é o cabeçalho do celular; na lateral do computador o menu abre
   * para cima, e recolhida mostra só o avatar.
   */
  posicao: "topo" | "lateral-aberta" | "lateral-recolhida";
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
          className={cn(
            "h-11 gap-3 px-1",
            posicao === "lateral-aberta" && "w-full justify-start pr-4",
          )}
          aria-label={`Conta de ${sessao.nome}`}
          title={posicao === "lateral-recolhida" ? sessao.nome : undefined}
        >
          <Avatar>
            <AvatarFallback>{iniciais(sessao.nome)}</AvatarFallback>
          </Avatar>
          {posicao === "lateral-aberta" ? (
            <span className="min-w-0 truncate text-left text-sm font-bold">
              {sessao.nome}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={posicao === "topo" ? "bottom" : "top"}
        align={posicao === "topo" ? "end" : "start"}
      >
        <DropdownMenuLabel>
          <span className="block text-sm font-bold">{sessao.nome}</span>
          <span className="block text-xs text-muted-foreground">
            {sessao.email}
          </span>
        </DropdownMenuLabel>
        {atalhos.map(({ para, rotulo, Icone }) => (
          <DropdownMenuItem key={para} asChild>
            <Link to={para}>
              <Icone aria-hidden />
              {rotulo}
            </Link>
          </DropdownMenuItem>
        ))}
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
  const privacidade: AtalhoDeArea = {
    para: "/privacidade",
    rotulo: "Configurações e privacidade",
    Icone: Settings,
  };
  const atalhos: readonly AtalhoDeArea[] = papeis.includes("admin")
    ? [
        privacidade,
        { para: "/admin", rotulo: "Painel da empresa", Icone: Building2 },
      ]
    : [privacidade];
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const [erro, setErro] = useState<string | null>(null);
  const { recolhida, alternar } = useLateralRecolhida();
  const ativo = (prefixos: readonly string[]) =>
    prefixos.some((prefixo) => caminho.startsWith(prefixo));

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
          <Marca para="/inicio" compacta={recolhida} />
          <BotaoRecolherLateral recolhida={recolhida} alternar={alternar} />
        </div>
        <nav aria-label="Principal">
          <ul className="flex flex-col gap-1">
            {itens
              .filter(({ noComputador }) => noComputador)
              .map(({ para, rotulo, Icone, prefixos }) => (
                <li key={para}>
                  <Link
                    to={para}
                    aria-current={ativo(prefixos) ? "page" : undefined}
                    title={recolhida ? rotulo : undefined}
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
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
        <div
          className={cn(
            "mt-auto flex gap-1",
            recolhida ? "flex-col items-center" : "flex-col",
          )}
        >
          <SinoNotificacoes
            cliente={cliente}
            comRotulo={!recolhida}
            modo="painel"
          />
          <Link
            to="/privacidade"
            aria-current={ativo(["/privacidade"]) ? "page" : undefined}
            title={recolhida ? "Configurações" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-pilula font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              recolhida ? "w-11 justify-center" : "px-3",
              ativo(["/privacidade"]) && "bg-card text-foreground",
            )}
          >
            <Settings aria-hidden className="size-5 shrink-0" />
            <span className={recolhida ? "sr-only" : undefined}>
              Configurações
            </span>
          </Link>
          <MenuDaConta
            sessao={sessao}
            cliente={cliente}
            atalhos={atalhos}
            aoFalhar={setErro}
            posicao={recolhida ? "lateral-recolhida" : "lateral-aberta"}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between gap-4 bg-background px-5 md:hidden">
          <Marca para="/inicio" compacta={false} />
          <div className="flex items-center gap-1">
            <SinoNotificacoes cliente={cliente} comRotulo={false} modo="link" />
            <MenuDaConta
              sessao={sessao}
              cliente={cliente}
              atalhos={atalhos}
              aoFalhar={setErro}
              posicao="topo"
            />
          </div>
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
          className="mx-auto w-full max-w-[1120px] flex-1 px-5 pt-2 pb-32 md:px-10 md:pt-8 md:pb-16"
        >
          {children}
        </main>
      </div>

      <TutorFlutuante cliente={cliente} />

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 bg-card pb-[env(safe-area-inset-bottom)] shadow-flutuante md:hidden"
      >
        <ul className="grid grid-cols-5">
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
                    "grid h-8 w-12 place-items-center rounded-pilula transition-colors",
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
