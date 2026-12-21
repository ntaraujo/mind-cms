import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import type { ClienteContrato, Notificacao } from "@mind/contrato";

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
  comRotulo,
}: {
  cliente: ClienteContrato;
  /** Na lateral aberta, o sino ganha o nome "Avisos" ao lado. */
  comRotulo: boolean;
}) {
  const [contagem, setContagem] = useState<Contagem>({ estado: "lendo" });
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });

  // Relê a contagem a cada troca de tela: marcar como lido acontece em outra.
  useEffect(() => {
    let ativo = true;
    cliente.notificacoes.caixa().then(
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
  }, [cliente, caminho]);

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

  return (
    <Link
      to="/notificacoes"
      aria-label={rotulo}
      title={rotulo}
      className={cn(
        "relative flex h-11 items-center gap-3 rounded-pilula font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        comRotulo ? "px-3" : "w-11 justify-center",
      )}
    >
      <Bell aria-hidden className="size-5 shrink-0" />
      {comRotulo ? <span aria-hidden>Avisos</span> : null}
      {falha !== null ? (
        <span
          aria-hidden
          className="absolute top-1 left-6 grid size-5 place-items-center rounded-redondo border-2 border-coral-escuro bg-light text-xs font-black text-coral-escuro"
        >
          !
        </span>
      ) : naoLidas === 0 ? null : (
        <span
          aria-hidden
          className="absolute top-1 left-6 grid h-5 min-w-5 place-items-center rounded-pilula bg-coral-escuro px-1 text-xs font-bold text-light"
        >
          {naoLidas > 9 ? "9+" : naoLidas}
        </span>
      )}
    </Link>
  );
}
