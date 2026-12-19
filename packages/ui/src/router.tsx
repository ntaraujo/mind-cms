import { createRouter } from "@tanstack/react-router";

import { TelaErro, TelaNaoEncontrada } from "./componentes/estados";
import { routeTree } from "./routeTree.gen";

export const getRouter = () =>
  createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPendingMs: 150,
    defaultErrorComponent: TelaErro,
    defaultNotFoundComponent: TelaNaoEncontrada,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
