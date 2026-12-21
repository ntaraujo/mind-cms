import { createRouter } from "@tanstack/react-router";

import { EsqueletoGenerico } from "./componentes/esqueletos";
import { TelaErro, TelaNaoEncontrada } from "./componentes/estados";
import { criarCliente } from "./contrato/cliente";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  let cliente: ReturnType<typeof criarCliente> | null = null;
  return createRouter({
    routeTree,
    context: {
      obterCliente: () => {
        if (cliente === null) cliente = criarCliente();
        return cliente;
      },
    },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPendingMs: 150,
    defaultPendingComponent: EsqueletoGenerico,
    defaultErrorComponent: TelaErro,
    defaultNotFoundComponent: TelaNaoEncontrada,
  });
};

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
