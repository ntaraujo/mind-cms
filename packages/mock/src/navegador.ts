import { createRouterClient } from "@orpc/server";

import type { ClienteContrato } from "@mind/contrato";

import { criarRoteadorMock, type CookieSessao } from "./roteador";

/**
 * O mock rodando dentro do navegador: o "servidor" e o "cookie" ficam na
 * memória da aba. Recarregar a página recomeça a história de demonstração.
 */
export const criarClienteMockNoNavegador = (): ClienteContrato => {
  let token: string | null = null;
  const cookie: CookieSessao = {
    ler: () => token,
    gravar: (novo) => {
      token = novo;
    },
  };
  return createRouterClient(criarRoteadorMock(), { context: { cookie } });
};
