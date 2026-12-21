import { useEffect, useState, useSyncExternalStore } from "react";
import { Data, Effect } from "effect";

/**
 * O pedido de instalação que o Chrome e o Edge mandam quando o app pode ser
 * instalado. O tipo não está na biblioteca DOM, então só o que usamos.
 */
interface PedidoInstalacao extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: "accepted" | "dismissed" }>;
}

const ehPedidoInstalacao = (evento: Event): evento is PedidoInstalacao =>
  "prompt" in evento && "userChoice" in evento;

let pedido: PedidoInstalacao | null = null;
let instalado = false;
/** A causa, quando o service worker não registrou: sem ele, nada instala. */
let falhaServiceWorker: string | null = null;
/** A causa, quando o navegador recusou o pedido de instalação. */
let falhaPedido: string | null = null;
const ouvintes = new Set<() => void>();
let formaAtual: FormaInstalacao | null = null;
const avisar = () => {
  formaAtual = lerForma();
  for (const ouvinte of ouvintes) ouvinte();
};

class RegistroServiceWorkerFalhou extends Data.TaggedError(
  "RegistroServiceWorkerFalhou",
)<{ readonly cause: unknown }> {}

/**
 * Registra o service worker e guarda o pedido de instalação, que pode chegar
 * antes de a tela de login montar. Chamado uma vez, na raiz do app.
 */
export const prepararInstalacao = () => {
  if ("serviceWorker" in navigator) {
    void Effect.runPromise(
      Effect.tryPromise({
        try: () => navigator.serviceWorker.register("/sw.js"),
        catch: (causa) => new RegistroServiceWorkerFalhou({ cause: causa }),
      }).pipe(
        Effect.asVoid,
        Effect.catch((falha) =>
          Effect.sync(() => {
            // Sem service worker o app funciona, mas não instala: a falha
            // aparece na tela de login, com a causa.
            falhaServiceWorker =
              falha.cause instanceof Error
                ? falha.cause.message
                : String(falha.cause);
            avisar();
          }),
        ),
      ),
    );
  }
  addEventListener("beforeinstallprompt", (evento) => {
    if (!ehPedidoInstalacao(evento)) return;
    evento.preventDefault();
    pedido = evento;
    avisar();
  });
  addEventListener("appinstalled", () => {
    pedido = null;
    instalado = true;
    avisar();
  });
};

export type FormaInstalacao =
  | { readonly forma: "indisponivel" }
  | { readonly forma: "instalado" }
  | { readonly forma: "botao"; readonly instalar: () => Promise<void> }
  | { readonly forma: "ios" }
  | {
      readonly forma: "falhou";
      readonly etapa: "registro" | "pedido";
      readonly motivo: string;
    };

/**
 * Abre o pedido do navegador. Se ele falhar, o pedido não serve mais (o
 * navegador só deixa usar uma vez) e a falha aparece com a causa.
 */
class PedidoInstalacaoFalhou extends Data.TaggedError(
  "PedidoInstalacaoFalhou",
)<{ readonly cause: unknown }> {}

const instalar = async () => {
  if (pedido === null) return;
  const atual = pedido;
  await Effect.runPromise(
    Effect.tryPromise({
      try: async () => {
        await atual.prompt();
        return atual.userChoice;
      },
      catch: (causa) => new PedidoInstalacaoFalhou({ cause: causa }),
    }).pipe(
      Effect.matchEffect({
        onSuccess: (escolha) =>
          Effect.sync(() => {
            if (escolha.outcome === "accepted") {
              pedido = null;
              instalado = true;
            }
          }),
        onFailure: (falha) =>
          Effect.sync(() => {
            pedido = null;
            falhaPedido =
              falha.cause instanceof Error
                ? falha.cause.message
                : String(falha.cause);
          }),
      }),
      Effect.andThen(Effect.sync(avisar)),
    ),
  );
};

const lerForma = (): FormaInstalacao => {
  if (instalado || matchMedia("(display-mode: standalone)").matches) {
    return { forma: "instalado" };
  }
  if (falhaServiceWorker !== null) {
    return { forma: "falhou", etapa: "registro", motivo: falhaServiceWorker };
  }
  if (falhaPedido !== null) {
    return { forma: "falhou", etapa: "pedido", motivo: falhaPedido };
  }
  if (pedido !== null) return { forma: "botao", instalar };
  // O Safari do iPhone não manda o pedido: instala pelo menu Compartilhar.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return { forma: "ios" };
  return { forma: "indisponivel" };
};

const INDISPONIVEL: FormaInstalacao = { forma: "indisponivel" };

export const useInstalacao = (): FormaInstalacao => {
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  const assinar = (ouvinte: () => void) => {
    ouvintes.add(ouvinte);
    return () => {
      ouvintes.delete(ouvinte);
    };
  };
  const lerInstantaneo = () => {
    if (!montado) return INDISPONIVEL;
    if (formaAtual === null) formaAtual = lerForma();
    return formaAtual;
  };
  return useSyncExternalStore(assinar, lerInstantaneo, () => INDISPONIVEL);
};
