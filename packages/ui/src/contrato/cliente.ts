import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { ClienteContrato, PedirUrlUploadSaida } from "@mind/contrato";

export type Implementacao = "mock" | "servidor";

/** A configuração lida, ou por que ela não vale. */
type LeituraImplementacao =
  | { readonly ok: true; readonly implementacao: Implementacao }
  | { readonly ok: false; readonly falha: Error };

const lerImplementacao = (): LeituraImplementacao => {
  const valor: unknown = import.meta.env["VITE_CONTRATO"];
  if (valor === "mock" || valor === "servidor") {
    return { ok: true, implementacao: valor };
  }
  return {
    ok: false,
    falha: new Error(
      `VITE_CONTRATO precisa ser "mock" ou "servidor"; veio ${JSON.stringify(valor)}`,
    ),
  };
};

const leitura = lerImplementacao();

/** Se a página é desenhada no servidor: só com o contrato do servidor. */
export const desenhaNoServidor =
  leitura.ok && leitura.implementacao === "servidor";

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

/**
 * O transporte da implementação configurada. Com a configuração inválida, a
 * promessa falha com a causa, e a rota raiz mostra a falha na TelaErro.
 */
export const criarTransporte = async () => {
  if (!leitura.ok) return Promise.reject(leitura.falha);
  switch (leitura.implementacao) {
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
