import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { ClienteContrato, PedirUrlUploadSaida } from "@mind/contrato";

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

export const criarTransporte = async () => {
  switch (implementacao) {
    case "mock": {
      const [
        { criarTransporteMockNoNavegador },
        { arquivosConteudo, demonstracao },
      ] = await Promise.all([import("@mind/mock"), import("./conteudo-mock")]);
      return criarTransporteMockNoNavegador(arquivosConteudo, demonstracao);
    }
    case "servidor": {
      const cliente = criarClienteServidor();
      const enviarUpload = (
        { urlUpload, cabecalhosUpload }: PedirUrlUploadSaida,
        arquivo: Blob,
        signal: AbortSignal,
      ) =>
        fetch(urlUpload, {
          method: "PUT",
          headers: cabecalhosUpload,
          body: arquivo,
          signal,
        });
      return { cliente, enviarUpload };
    }
  }
};
