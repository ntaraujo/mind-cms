import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

import type { ClienteContrato } from "@mind/contrato";

/**
 * A única peça da UI que sabe quem implementa o contrato. As telas recebem
 * um `ClienteContrato` e não mudam quando o servidor real entrar.
 */
export type Implementacao = "mock" | "servidor";

const lerImplementacao = (): Implementacao => {
  const valor: unknown = import.meta.env["VITE_CONTRATO"];
  if (valor === "mock" || valor === "servidor") return valor;
  throw new Error(
    `VITE_CONTRATO precisa ser "mock" ou "servidor"; veio ${JSON.stringify(valor)}`,
  );
};

export const implementacao = lerImplementacao();

const criarCliente = async (): Promise<ClienteContrato> => {
  switch (implementacao) {
    case "mock": {
      // Import dinâmico: o build com o servidor real não carrega o mock.
      const [{ criarClienteMockNoNavegador }, { arquivosConteudo }] =
        await Promise.all([import("@mind/mock"), import("./conteudo-mock")]);
      return criarClienteMockNoNavegador(arquivosConteudo);
    }
    case "servidor":
      return createORPCClient(
        new RPCLink({
          url: new URL("/rpc", window.location.origin),
          fetch: (requisicao, opcoes) =>
            fetch(requisicao, { ...opcoes, credentials: "include" }),
        }),
      );
  }
};

let cliente: Promise<ClienteContrato> | null = null;

/** Um cliente por aba: no mock, é ele que guarda a sessão e o progresso. */
export const obterCliente = (): Promise<ClienteContrato> => {
  if (cliente === null) cliente = criarCliente();
  return cliente;
};
