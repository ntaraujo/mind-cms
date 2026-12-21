import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, LoaderCircle } from "lucide-react";

import type { ClienteContrato } from "@mind/contrato";

import { ItemAviso, useAvisos } from "@/componentes/avisos";
import { itemDaLateral, rotuloDaLateral } from "@/componentes/lateral";
import type { ProjecaoNotificacoes } from "@/componentes/projecao-notificacoes";
import { Button } from "@/componentes/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/componentes/ui/popover";
import { cn } from "@/lib/utils";

/**
 * O sino com o número de avisos não lidos, que sobe quando chega um novo.
 * Se a contagem ou a escuta falhar, o sino mostra o alerta e leva para a
 * tela de avisos, que traz a causa e o botão de tentar de novo.
 */
export function SinoNotificacoes({
  cliente,
  projecaoNotificacoes,
  naLateral,
  modo,
}: {
  cliente: ClienteContrato;
  projecaoNotificacoes: ProjecaoNotificacoes;
  /** Na lateral, o sino ganha o nome "Avisos", visível com ela aberta. */
  naLateral: boolean;
  /**
   * `link` leva à página de avisos (celular); `painel` abre os avisos
   * recentes ao lado do menu, com o link para ver todos (computador).
   */
  modo: "link" | "painel";
}) {
  const [aberto, setAberto] = useState(false);
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });
  const { projecao, conexao } = projecaoNotificacoes;

  const falha =
    projecao.falha !== null
      ? projecao.falha
      : conexao.estado === "caiu"
        ? conexao.motivo
        : null;
  const naoLidas = projecao.itens.filter((item) => item.lidaEm === null).length;

  const rotulo =
    falha !== null
      ? `Avisos: não conseguimos atualizar (${falha})`
      : naoLidas === 0
        ? "Avisos"
        : `Avisos, ${naoLidas} ${naoLidas === 1 ? "novo" : "novos"}`;

  // Na própria página de avisos o sino fica marcado, como os itens do menu.
  const naPaginaDeAvisos = caminho.startsWith("/notificacoes");
  const classe = cn(
    "relative h-11",
    naLateral
      ? itemDaLateral
      : "flex w-11 items-center justify-center rounded-pilula font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
    naPaginaDeAvisos && "bg-card text-foreground",
  );
  const nome = naLateral ? (
    <span aria-hidden className={rotuloDaLateral}>
      Avisos
    </span>
  ) : null;
  // O selo fica no canto de cima do sino, onde quer que o sino esteja.
  const canto = naLateral ? "left-[30px]" : "left-6";

  if (modo === "link") {
    return (
      <Link
        to="/notificacoes"
        aria-current={naPaginaDeAvisos ? "page" : undefined}
        aria-label={rotulo}
        title={rotulo}
        className={classe}
      >
        <Bell aria-hidden className="size-5 shrink-0" />
        {nome}
        {falha !== null ? (
          <span
            aria-hidden
            className={cn(
              "absolute top-1 grid size-5 place-items-center rounded-redondo border-2 border-coral-escuro bg-light text-xs font-black text-coral-escuro",
              canto,
            )}
          >
            !
          </span>
        ) : naoLidas === 0 ? null : (
          <span
            aria-hidden
            className={cn(
              "absolute top-1 grid h-5 min-w-5 place-items-center rounded-pilula bg-coral-escuro px-1 text-xs font-bold text-light",
              canto,
            )}
          >
            {naoLidas > 9 ? "9+" : naoLidas}
          </span>
        )}
      </Link>
    );
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger
        aria-current={naPaginaDeAvisos ? "page" : undefined}
        aria-label={rotulo}
        title={rotulo}
        className={classe}
      >
        <Bell aria-hidden className="size-5 shrink-0" />
        {nome}
        {falha !== null ? (
          <span
            aria-hidden
            className={cn(
              "absolute top-1 grid size-5 place-items-center rounded-redondo border-2 border-coral-escuro bg-light text-xs font-black text-coral-escuro",
              canto,
            )}
          >
            !
          </span>
        ) : naoLidas === 0 ? null : (
          <span
            aria-hidden
            className={cn(
              "absolute top-1 grid h-5 min-w-5 place-items-center rounded-pilula bg-coral-escuro px-1 text-xs font-bold text-light",
              canto,
            )}
          >
            {naoLidas > 9 ? "9+" : naoLidas}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent side="right" align="end" className="p-2">
        <PainelAvisos
          cliente={cliente}
          projecaoNotificacoes={projecaoNotificacoes}
          aoSair={() => setAberto(false)}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Os avisos mais recentes, no painel do sino. */
function PainelAvisos({
  cliente,
  projecaoNotificacoes,
  aoSair,
}: {
  cliente: ClienteContrato;
  projecaoNotificacoes: ProjecaoNotificacoes;
  aoSair: () => void;
}) {
  const { projecao, tentarNovamente } = projecaoNotificacoes;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 px-2 pt-1">
        <p className="font-black tracking-[-0.02em]">Avisos</p>
        <Link
          to="/notificacoes"
          onClick={aoSair}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-bold underline underline-offset-4"
        >
          Ver todos
        </Link>
      </div>
      {projecao.estado === "lendo" ? (
        <p
          role="status"
          className="inline-flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground"
        >
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Carregando os avisos.
        </p>
      ) : null}
      {projecao.estado === "falhou" ? (
        <div role="alert" className="px-2 py-3 text-sm font-bold">
          <p>Não conseguimos carregar os avisos: {projecao.falha}</p>
          <Button size="sm" variant="outline" onClick={tentarNovamente}>
            Tentar de novo
          </Button>
        </div>
      ) : null}
      {projecao.estado === "lida" ? (
        <ListaDoPainel
          cliente={cliente}
          projecaoNotificacoes={projecaoNotificacoes}
          aoSair={aoSair}
        />
      ) : null}
    </div>
  );
}

function ListaDoPainel({
  cliente,
  projecaoNotificacoes,
  aoSair,
}: {
  cliente: ClienteContrato;
  projecaoNotificacoes: ProjecaoNotificacoes;
  aoSair: () => void;
}) {
  const avisos = useAvisos(cliente, projecaoNotificacoes);
  if (avisos.itens.length === 0) {
    return (
      <p className="px-2 py-3 text-sm text-muted-foreground">
        Nenhum aviso por enquanto.
      </p>
    );
  }
  return (
    <>
      <ul className="flex max-h-[60dvh] flex-col gap-1 overflow-y-auto">
        {avisos.itens.slice(0, 6).map((notificacao) => (
          <li key={notificacao.id}>
            <ItemAviso
              notificacao={notificacao}
              ocupado={avisos.estaPendente({
                tipo: "acaoRapida",
                id: notificacao.id,
              })}
              marcando={avisos.estaPendente({
                tipo: "marcarLida",
                id: notificacao.id,
              })}
              aoAbrir={() => {
                void avisos.marcarLida(notificacao);
                aoSair();
              }}
              aoMarcarLida={() => void avisos.marcarLida(notificacao)}
              aoAcaoRapida={() => void avisos.acaoRapida(notificacao)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
