import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, LoaderCircle } from "lucide-react";

import type {
  CaixaNotificacoes,
  ClienteContrato,
  Notificacao,
} from "@mind/contrato";

/** Quantos avisos o painel do sino mostra; o resto fica em "Ver todos". */
const AVISOS_NO_PAINEL = 8;

import { ItemAviso, useAvisos } from "@/componentes/avisos";
import { itemDaLateral, rotuloDaLateral } from "@/componentes/lateral";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/componentes/ui/popover";
import { cn } from "@/lib/utils";

const motivoDe = (erro: unknown) =>
  erro instanceof Error ? erro.message : String(erro);

/** Como está a escuta dos avisos novos; a queda traz a causa e o religar. */
export type ConexaoAvisos =
  | { readonly estado: "ligada" }
  | {
      readonly estado: "caiu";
      readonly motivo: string;
      readonly religar: () => void;
    };

/**
 * Escuta as notificações novas pelo fluxo em tempo real do contrato. A
 * conexão fecha quando a tela sai; nada é consultado em intervalo. Se o
 * fluxo falhar ou terminar sem a tela pedir, a queda volta com a causa, e
 * religar só acontece quando quem usa o hook pede.
 */
export const useNotificacoesNovas = (
  cliente: ClienteContrato,
  aoChegar: (notificacao: Notificacao) => void,
): ConexaoAvisos => {
  const aoChegarAtual = useRef(aoChegar);
  aoChegarAtual.current = aoChegar;
  const [tentativa, setTentativa] = useState(0);
  const [queda, setQueda] = useState<string | null>(null);

  const religar = useCallback(() => {
    setQueda(null);
    setTentativa((atual) => atual + 1);
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    const escutar = async () => {
      const fluxo = await cliente.notificacoes.acompanhar(undefined, {
        signal: controle.signal,
      });
      for await (const notificacao of fluxo) aoChegarAtual.current(notificacao);
    };
    escutar().then(
      () => {
        if (controle.signal.aborted) return;
        setQueda("A conexão de avisos foi encerrada.");
      },
      (erro: unknown) => {
        if (controle.signal.aborted) return;
        setQueda(motivoDe(erro));
      },
    );
    return () => controle.abort();
  }, [cliente, tentativa]);

  return queda === null
    ? { estado: "ligada" }
    : { estado: "caiu", motivo: queda, religar };
};

type Contagem =
  | { readonly estado: "lendo" }
  | { readonly estado: "lida"; readonly naoLidas: number }
  | { readonly estado: "falhou"; readonly motivo: string };

/**
 * O sino com o número de avisos não lidos, que sobe quando chega um novo.
 * Se a contagem ou a escuta falhar, o sino mostra o alerta e leva para a
 * tela de avisos, que traz a causa e o botão de tentar de novo.
 */
export function SinoNotificacoes({
  cliente,
  naLateral,
  modo,
}: {
  cliente: ClienteContrato;
  /** Na lateral, o sino ganha o nome "Avisos", visível com ela aberta. */
  naLateral: boolean;
  /**
   * `link` leva à página de avisos (celular); `painel` abre os avisos
   * recentes ao lado do menu, com o link para ver todos (computador).
   */
  modo: "link" | "painel";
}) {
  const [contagem, setContagem] = useState<Contagem>({ estado: "lendo" });
  const [aberto, setAberto] = useState(false);
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });

  // Relê a contagem a cada troca de tela: marcar como lido acontece em outra.
  useEffect(() => {
    let ativo = true;
    // Uma página mínima basta: a contagem vem da caixa inteira.
    cliente.notificacoes.caixa({ limite: 1, cursor: null }).then(
      (caixa) => {
        if (ativo) setContagem({ estado: "lida", naoLidas: caixa.naoLidas });
      },
      (erro: unknown) => {
        if (ativo) setContagem({ estado: "falhou", motivo: motivoDe(erro) });
      },
    );
    return () => {
      ativo = false;
    };
    // Fechar o painel também relê: lá dentro a pessoa pode ter lido avisos.
  }, [cliente, caminho, aberto]);

  const conexao = useNotificacoesNovas(cliente, () =>
    setContagem((atual) =>
      atual.estado === "lida"
        ? { estado: "lida", naoLidas: atual.naoLidas + 1 }
        : atual,
    ),
  );

  // Trocar de tela é o pedido de religar: a tela de avisos mostra a causa.
  const religar = conexao.estado === "caiu" ? conexao.religar : null;
  const ultimoCaminho = useRef(caminho);
  useEffect(() => {
    if (ultimoCaminho.current === caminho) return;
    ultimoCaminho.current = caminho;
    if (religar !== null) religar();
  }, [caminho, religar]);

  const falha =
    contagem.estado === "falhou"
      ? contagem.motivo
      : conexao.estado === "caiu"
        ? conexao.motivo
        : null;
  const naoLidas = contagem.estado === "lida" ? contagem.naoLidas : 0;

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
        <PainelAvisos cliente={cliente} aoSair={() => setAberto(false)} />
      </PopoverContent>
    </Popover>
  );
}

/** Os avisos mais recentes, no painel do sino. */
function PainelAvisos({
  cliente,
  aoSair,
}: {
  cliente: ClienteContrato;
  aoSair: () => void;
}) {
  const [caixa, setCaixa] = useState<
    | { readonly estado: "lendo" }
    | { readonly estado: "lida"; readonly caixa: CaixaNotificacoes }
    | { readonly estado: "falhou" }
  >({ estado: "lendo" });
  useEffect(() => {
    let ativo = true;
    // O painel mostra os mais recentes; "Ver todos" leva à lista inteira.
    cliente.notificacoes.caixa({ limite: AVISOS_NO_PAINEL, cursor: null }).then(
      (lida) => {
        if (ativo) setCaixa({ estado: "lida", caixa: lida });
      },
      (erro: unknown) => {
        console.error(`Avisos do painel: ${motivoDe(erro)}`);
        if (ativo) setCaixa({ estado: "falhou" });
      },
    );
    return () => {
      ativo = false;
    };
  }, [cliente]);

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
      {caixa.estado === "lendo" ? (
        <p
          role="status"
          className="inline-flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground"
        >
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Carregando os avisos.
        </p>
      ) : null}
      {caixa.estado === "falhou" ? (
        <p role="alert" className="px-2 py-3 text-sm font-bold">
          Não conseguimos carregar os avisos agora.
        </p>
      ) : null}
      {caixa.estado === "lida" ? (
        <ListaDoPainel cliente={cliente} caixa={caixa.caixa} aoSair={aoSair} />
      ) : null}
    </div>
  );
}

function ListaDoPainel({
  cliente,
  caixa,
  aoSair,
}: {
  cliente: ClienteContrato;
  caixa: CaixaNotificacoes;
  aoSair: () => void;
}) {
  const avisos = useAvisos(cliente, caixa);
  if (avisos.itens.length === 0) {
    return (
      <p className="px-2 py-3 text-sm text-muted-foreground">
        Nenhum aviso por enquanto.
      </p>
    );
  }
  return (
    <>
      {avisos.erro === null ? null : (
        <p role="alert" className="px-2 text-sm font-bold">
          {avisos.erro}
        </p>
      )}
      <ul className="flex max-h-[60dvh] flex-col gap-1 overflow-y-auto">
        {avisos.itens.slice(0, 6).map((notificacao) => (
          <li key={notificacao.id}>
            <ItemAviso
              notificacao={notificacao}
              ocupado={avisos.ocupado === notificacao.id}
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
