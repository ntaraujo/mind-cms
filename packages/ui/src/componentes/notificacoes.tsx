import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import type { ClienteContrato, Notificacao } from "@mind/contrato";

import { cn } from "@/lib/utils";

/**
 * Escuta as notificações novas pelo fluxo em tempo real do contrato. A
 * conexão fecha quando a tela sai; nada é consultado em intervalo.
 */
export const useNotificacoesNovas = (
  cliente: ClienteContrato,
  aoChegar: (notificacao: Notificacao) => void,
) => {
  const aoChegarAtual = useRef(aoChegar);
  aoChegarAtual.current = aoChegar;
  useEffect(() => {
    const controle = new AbortController();
    const escutar = async () => {
      const fluxo = await cliente.notificacoes.acompanhar(undefined, {
        signal: controle.signal,
      });
      for await (const notificacao of fluxo) aoChegarAtual.current(notificacao);
    };
    escutar().catch((erro: unknown) => {
      if (controle.signal.aborted) return;
      throw erro;
    });
    return () => controle.abort();
  }, [cliente]);
};

/** O sino com o número de avisos não lidos, que sobe quando chega um novo. */
export function SinoNotificacoes({ cliente }: { cliente: ClienteContrato }) {
  const [naoLidas, setNaoLidas] = useState<number | null>(null);
  const caminho = useRouterState({
    select: (estado) => estado.location.pathname,
  });

  // Relê a contagem a cada troca de tela: marcar como lido acontece em outra.
  useEffect(() => {
    let ativo = true;
    void cliente.notificacoes.caixa().then((caixa) => {
      if (ativo) setNaoLidas(caixa.naoLidas);
    });
    return () => {
      ativo = false;
    };
  }, [cliente, caminho]);

  useNotificacoesNovas(cliente, () =>
    setNaoLidas((atual) => (atual === null ? 1 : atual + 1)),
  );

  const rotulo =
    naoLidas === null || naoLidas === 0
      ? "Avisos"
      : `Avisos, ${naoLidas} ${naoLidas === 1 ? "novo" : "novos"}`;

  return (
    <Link
      to="/notificacoes"
      aria-label={rotulo}
      className="relative grid size-11 place-items-center rounded-redondo transition-colors hover:bg-muted"
    >
      <Bell aria-hidden className="size-5" />
      {naoLidas === null || naoLidas === 0 ? null : (
        <span
          aria-hidden
          className={cn(
            "absolute top-1 right-1 grid h-5 min-w-5 place-items-center rounded-pilula bg-coral-escuro px-1 text-xs font-bold text-light",
          )}
        >
          {naoLidas > 9 ? "9+" : naoLidas}
        </span>
      )}
    </Link>
  );
}
