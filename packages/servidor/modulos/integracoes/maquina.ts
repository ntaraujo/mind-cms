import type { EntregaWebhook } from "@mind/contrato";
import { createMachine, transition } from "xstate";

const maquina = createMachine({
  initial: "aguardando",
  states: {
    aguardando: {
      on: { iniciar: "tentando", esgotar: "esgotada" },
    },
    tentando: {
      on: {
        iniciar: "tentando",
        entregar: "entregue",
        falhar: "falhou",
        cancelar: "cancelada",
        esgotar: "esgotada",
      },
    },
    falhou: {
      on: { iniciar: "tentando", esgotar: "esgotada" },
    },
    entregue: { type: "final" },
    cancelada: { type: "final" },
    esgotada: { type: "final" },
  },
});

type EventoEntrega =
  | { readonly type: "iniciar" }
  | { readonly type: "entregar" }
  | { readonly type: "falhar" }
  | { readonly type: "cancelar" }
  | { readonly type: "esgotar" };

export const transicionarEntrega = (
  situacao: EntregaWebhook["situacao"],
  evento: EventoEntrega,
) => {
  const atual = maquina.resolveState({ value: situacao, context: {} });
  if (!atual.can(evento)) return null;
  const [proximo] = transition(maquina, atual, evento);
  if (proximo.matches("aguardando")) return "aguardando";
  if (proximo.matches("tentando")) return "tentando";
  if (proximo.matches("falhou")) return "falhou";
  if (proximo.matches("entregue")) return "entregue";
  if (proximo.matches("cancelada")) return "cancelada";
  return "esgotada";
};
