import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

import type { ClienteContrato, PedirUrlUploadSaida } from "@mind/contrato";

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

/**
 * Envia os bytes de um arquivo para a URL assinada que a Mídia devolveu. No
 * servidor real é um PUT direto ao armazenamento, cancelado pelo sinal; no
 * mock, a mesma instância em memória que reservou o envio recebe o PUT e
 * responde na hora.
 */
export type EnviarUpload = (
  envio: PedirUrlUploadSaida,
  arquivo: Blob,
  sinal: AbortSignal,
) => Promise<Response>;

interface Conexao {
  readonly cliente: ClienteContrato;
  readonly enviarUpload: EnviarUpload;
}

const criarConexao = async (): Promise<Conexao> => {
  switch (implementacao) {
    case "mock": {
      // Import dinâmico: o build com o servidor real não carrega o mock.
      const [{ criarTransporteMockNoNavegador }, { arquivosConteudo }] =
        await Promise.all([import("@mind/mock"), import("./conteudo-mock")]);
      return criarTransporteMockNoNavegador(arquivosConteudo);
    }
    case "servidor":
      return {
        cliente: createORPCClient(
          new RPCLink({
            url: new URL("/rpc", window.location.origin),
            fetch: (requisicao, opcoes) =>
              fetch(requisicao, { ...opcoes, credentials: "include" }),
          }),
        ),
        enviarUpload: ({ urlUpload, cabecalhosUpload }, arquivo, sinal) =>
          fetch(urlUpload, {
            method: "PUT",
            headers: cabecalhosUpload,
            body: arquivo,
            signal: sinal,
          }),
      };
  }
};

let conexao: Promise<Conexao> | null = null;

const obterConexao = (): Promise<Conexao> => {
  if (conexao === null) conexao = criarConexao();
  return conexao;
};

/** Um cliente por aba: no mock, é ele que guarda a sessão e o progresso. */
export const obterCliente = async (): Promise<ClienteContrato> =>
  (await obterConexao()).cliente;

/** O envio de arquivos da mesma conexão do cliente. */
export const obterEnvioUpload = async (): Promise<EnviarUpload> =>
  (await obterConexao()).enviarUpload;
