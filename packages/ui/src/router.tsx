import { createRouter } from "@tanstack/react-router";
import { z } from "zod";

import { Carregando, TelaErro, TelaNaoEncontrada } from "./componentes/estados";
import { routeTree } from "./routeTree.gen";

// Mensagens de validação do zod em português do Brasil no lado da UI (o mock
// no navegador valida com o mesmo zod). O servidor real valida no Worker e
// não muda com isto.
z.config(z.locales.ptBR());

export const getRouter = () =>
  createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPendingMs: 150,
    defaultPendingComponent: Carregando,
    defaultErrorComponent: TelaErro,
    defaultNotFoundComponent: TelaNaoEncontrada,
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
