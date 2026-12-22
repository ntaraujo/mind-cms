import {
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Link,
  useRouteContext,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import {
  Building2,
  CalendarDays,
  ChartNoAxesColumn,
  House,
  LibraryBig,
  LogOut,
  type LucideIcon,
  MessageCircleQuestion,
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
import {
  ProvedorNotificacoes,
  useProjecao,
} from "@/componentes/projecao-notificacoes";
import { colunasDoTutor, TutorFlutuante } from "@/componentes/tutor-flutuante";
import { chamar } from "@/contrato/erros";
import { executar } from "@/lib/chamada";
import { SaidaVideo } from "@/lib/progresso-video";
import { itemDaLateral, rotuloDaLateral } from "@/componentes/lateral";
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

/**
 * A partir de 1280px (`xl`) cabem a lateral aberta (248px), o conteúdo e o
 * Tutor ao lado; abaixo disso, ou com o Tutor aberto, a lateral fica só nos
 * ícones e abre por cima do conteúdo, sem empurrá-lo, ao passar o mouse ou
 * chegar nela pelo teclado. Os ícones não mudam de lugar ao abrir: cada um
 * fica centrado na faixa de 88px. O layout usa as mesmas colunas.
 */
export const colunasDaLateral = (
  aberta: boolean,
  largura: LarguraDaLateral = "padrao",
) =>
  !aberta
    ? "md:[--lateral:88px]"
    : largura === "larga"
      ? "md:[--lateral:88px] xl:[--lateral:280px]"
      : "md:[--lateral:88px] xl:[--lateral:248px]";

/**
 * A lateral da plataforma tem rótulos mais longos ("Documentos de apoio",
 * "Qualidade do tutor"): aberta, ela é mais larga, para o fundo do item ativo
 * caber o texto inteiro com folga.
 */
export type LarguraDaLateral = "padrao" | "larga";

const classesDaLateral: Readonly<Record<LarguraDaLateral, string>> = {
  padrao:
    "hover:w-[248px] has-[:focus-visible]:w-[248px] has-[[data-state=open]]:w-[248px] xl:data-[aberta=true]:w-[248px]",
  larga:
    "hover:w-[280px] has-[:focus-visible]:w-[280px] has-[[data-state=open]]:w-[280px] xl:data-[aberta=true]:w-[280px]",
};

export function LateralDoComputador({
  aberta,
  largura = "padrao",
  children,
}: {
  /** Aberta por padrão quando a tela é larga; recolhe com o Tutor ao lado. */
  aberta: boolean;
  largura?: LarguraDaLateral;
  children: ReactNode;
}) {
  return (
    <div className="relative hidden md:block">
      <aside
        data-aberta={aberta}
        className={cn(
          "group/lateral fixed inset-y-0 left-0 z-40 flex w-[88px] flex-col gap-8 overflow-x-hidden overflow-y-auto bg-background px-4 py-4 transition-[width,box-shadow] duration-300 ease-mind hover:shadow-flutuante has-[:focus-visible]:shadow-flutuante has-[[data-state=open]]:shadow-flutuante xl:data-[aberta=true]:shadow-none!",
          classesDaLateral[largura],
        )}
      >
        {children}
      </aside>
    </div>
  );
}

/** A marca leva ao começo da área em que a pessoa está. */
export function Marca({
  para,
  naLateral,
}: {
  para: "/inicio" | "/admin" | "/plataforma";
  /** Na lateral, o nome aparece só com ela aberta. */
  naLateral: boolean;
}) {
  return (
    <Link
      to={para}
      className={cn(
        "flex h-11 items-center gap-3 rounded-pilula text-lg font-black tracking-[-0.03em]",
        naLateral ? "pl-[10px]" : "pr-3",
      )}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-quadro bg-primary"
      >
        <span className="size-3 rounded-redondo bg-coral" />
      </span>
      <span className={naLateral ? rotuloDaLateral : undefined}>Trilhas</span>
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
   * para cima e o nome aparece com a lateral aberta.
   */
  posicao: "topo" | "lateral";
}) {
  const router = useRouter();
  const video = useContext(SaidaVideo);
  const sair = async () => {
    if (video !== null) {
      if (video.saindo()) return;
      const preparo = await chamar(video.preparar());
      if (!preparo.ok)
        aoFalhar(`Falha ao registrar o avanço: ${preparo.mensagem}`);
    }
    const resultado = await executar((signal) =>
      cliente.identidade.sair(undefined, { signal }),
    );
    if (!resultado.ok) {
      video?.liberar();
      aoFalhar(`Não conseguimos sair: ${resultado.mensagem}`);
      return;
    }
    await router.navigate({ to: "/entrar" });
    video?.encerrar();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            "h-11 gap-3",
            posicao === "lateral"
              ? "w-full justify-start pr-3 pl-[10px]"
              : "px-1",
          )}
          aria-label={`Conta de ${sessao.nome}`}
        >
          <Avatar>
            <AvatarFallback>{iniciais(sessao.nome)}</AvatarFallback>
          </Avatar>
          {posicao === "lateral" ? (
            <span
              className={cn(
                rotuloDaLateral,
                "min-w-0 truncate text-left text-sm font-bold",
              )}
            >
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
  // No computador, Configurações fica à vista no pé da lateral; no
  // celular, o menu da conta é o único caminho até ela.
  const painel: readonly AtalhoDeArea[] = papeis.includes("admin")
    ? [{ para: "/admin", rotulo: "Painel da empresa", Icone: Building2 }]
    : [];
  const atalhosDoCelular: readonly AtalhoDeArea[] = [
    { para: "/privacidade", rotulo: "Configurações", Icone: Settings },
    ...painel,
  ];
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const [tutorAberto, setTutorAberto] = useState(false);
  const telaCheiaNoCelular = caminho.startsWith("/tutor");
  const ativo = (prefixos: readonly string[]) =>
    prefixos.some((prefixo) => caminho.startsWith(prefixo));
  const projecao = useProjecao(cliente);
  const { acesso, filaProgressoVideo } = useRouteContext({ from: "/_aluno" });
  if (!acesso.ok) throw acesso.erro;
  const video = filaProgressoVideo.saida(acesso.sessao);
  const erro = useSyncExternalStore(video.assinar, video.aviso, video.aviso);

  const estrutura = (
    <ProvedorNotificacoes valor={projecao}>
      <div
        className={cn(
          "min-h-dvh transition-[grid-template-columns] duration-300 ease-mind md:grid md:grid-cols-[var(--lateral)_minmax(0,1fr)_var(--tutor)]",
          colunasDaLateral(!tutorAberto),
          colunasDoTutor(tutorAberto),
        )}
      >
        <a
          href="#conteudo"
          className="sr-only z-50 rounded-pilula bg-primary px-5 py-3 font-bold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Pular para o conteúdo
        </a>

        <LateralDoComputador aberta={!tutorAberto}>
          <Marca para="/inicio" naLateral />
          <nav aria-label="Principal">
            <ul className="flex flex-col gap-1">
              {itens
                .filter(({ noComputador }) => noComputador)
                .map(({ para, rotulo, Icone, prefixos }) => (
                  <li key={para}>
                    <Link
                      to={para}
                      aria-current={ativo(prefixos) ? "page" : undefined}
                      className={cn(
                        itemDaLateral,
                        "h-12",
                        ativo(prefixos) && "bg-card text-foreground",
                      )}
                    >
                      <Icone aria-hidden className="size-5 shrink-0" />
                      <span className={rotuloDaLateral}>{rotulo}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
          <div className="mt-auto flex flex-col gap-1">
            <SinoNotificacoes
              cliente={cliente}
              projecaoNotificacoes={projecao}
              naLateral
              modo="painel"
            />
            <Link
              to="/privacidade"
              aria-current={ativo(["/privacidade"]) ? "page" : undefined}
              className={cn(
                itemDaLateral,
                "h-11",
                ativo(["/privacidade"]) && "bg-card text-foreground",
              )}
            >
              <Settings aria-hidden className="size-5 shrink-0" />
              <span className={rotuloDaLateral}>Configurações</span>
            </Link>
            <MenuDaConta
              sessao={sessao}
              cliente={cliente}
              atalhos={painel}
              aoFalhar={video.avisar}
              posicao="lateral"
            />
          </div>
        </LateralDoComputador>

        <div className="flex min-w-0 flex-col">
          <header
            className={cn(
              "sticky top-0 z-30 flex h-[72px] items-center justify-between gap-4 bg-background px-5 md:hidden",
              telaCheiaNoCelular && "hidden",
            )}
          >
            <Marca para="/inicio" naLateral={false} />
            <div className="flex items-center gap-1">
              <SinoNotificacoes
                cliente={cliente}
                projecaoNotificacoes={projecao}
                naLateral={false}
                modo="link"
              />
              <MenuDaConta
                sessao={sessao}
                cliente={cliente}
                atalhos={atalhosDoCelular}
                aoFalhar={video.avisar}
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
            className={cn(
              "mx-auto w-full max-w-[1120px] flex-1 md:pt-8 md:pb-16 md:pl-10",
              telaCheiaNoCelular ? "max-md:p-0" : "px-5 pt-2 pb-40",
              tutorAberto ? "md:pr-10" : "md:pr-24",
            )}
          >
            {children}
          </main>
        </div>

        <TutorFlutuante
          cliente={cliente}
          aberto={tutorAberto}
          aoMudar={setTutorAberto}
        />

        <nav
          aria-label="Principal"
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 bg-card pb-[env(safe-area-inset-bottom)] shadow-flutuante md:hidden",
            telaCheiaNoCelular && "hidden",
          )}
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
    </ProvedorNotificacoes>
  );
  return <SaidaVideo value={video}>{estrutura}</SaidaVideo>;
}
