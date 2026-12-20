import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { criarClienteMockNoNavegador } from "@mind/mock";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { ClienteContrato } from "@mind/contrato";
import { arquivosConteudo } from "./conteudo-mock";

export type Implementacao = "mock" | "servidor";

const lerImplementacao = (): Implementacao => {
  const valor: unknown = import.meta.env["VITE_CONTRATO"];
  if (valor === "mock" || valor === "servidor") return valor;
  throw new Error(
    `VITE_CONTRATO precisa ser "mock" ou "servidor"; veio ${JSON.stringify(valor)}`,
  );
};

export const implementacao = lerImplementacao();

const criarClienteServidor = createIsomorphicFn()
  .server(() => {
    const request = getRequest();
    const cookie = request.headers.get("cookie");
    return createORPCClient<ClienteContrato>(
      new RPCLink({
        url: new URL("/rpc", request.url),
        fetch: (requisicao, opcoes) => {
          const headers = new Headers(requisicao.headers);
          if (cookie !== null) headers.set("cookie", cookie);
          return fetch(requisicao, { ...opcoes, headers });
        },
      }),
    );
  })
  .client(() =>
    createORPCClient<ClienteContrato>(
      new RPCLink({
        url: new URL("/rpc", window.location.origin),
        fetch: (requisicao, opcoes) =>
          fetch(requisicao, { ...opcoes, credentials: "include" }),
      }),
    ),
  );

export const criarCliente = (): ClienteContrato => {
  switch (implementacao) {
    case "mock":
      return criarClienteMockNoNavegador(arquivosConteudo);
    case "servidor":
      return criarClienteServidor();
  }
};
