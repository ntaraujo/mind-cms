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
      on: { iniciar: "tentando", esgotar: "esgotada", entregar: "entregue" },
    },
    entregue: { type: "final" },
    cancelada: { on: { entregar: "entregue" } },
    esgotada: { on: { entregar: "entregue" } },
  } satisfies Record<
    EntregaWebhook["situacao"],
    { on: object } | { type: "final" }
  >,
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
  switch (proximo.value) {
    case "aguardando":
    case "tentando":
    case "falhou":
    case "entregue":
    case "cancelada":
    case "esgotada":
      return proximo.value;
    default:
      throw new Error("Estado de entrega não reconhecido");
  }
};
