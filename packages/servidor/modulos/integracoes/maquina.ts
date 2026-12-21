import type { EntregaWebhook } from "@mind/contrato";
import { setup, transition } from "xstate";

const maquina = setup({}).createMachine({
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
  return proximo.value;
};
