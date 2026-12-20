import { createRouterClient } from "@orpc/server";

import type { ClienteContrato } from "@mind/contrato";

import type { ArquivosConteudo } from "./dados/catalogo";
import { criarMock, type CookieSessao } from "./roteador";

/**
 * O mock rodando dentro do navegador: o "servidor" e o "cookie" ficam na
 * memória da aba. Recarregar a página volta ao estado inicial.
 */
export const criarClienteMockNoNavegador = (
  arquivos: ArquivosConteudo,
): ClienteContrato => {
  let token: string | null = null;
  const cookie: CookieSessao = {
    ler: () => token,
    gravar: (novo) => {
      token = novo;
    },
  };
  // A aba não representa a fronteira de credenciais do provedor de vídeo.
  return createRouterClient(
    criarMock(arquivos, cookie, {
      lerChaveGerida: () => null,
      resolverChaveDoProvedor: () => null,
    }),
  );
};
