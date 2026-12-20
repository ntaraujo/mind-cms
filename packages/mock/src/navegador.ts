import { createRouterClient } from "@orpc/server";

import type { ClienteContrato, PedirUrlUploadSaida } from "@mind/contrato";

import type { ArquivosConteudo } from "./dados/catalogo";
import { criarMockComUpload, type CookieSessao } from "./roteador";

/**
 * Sessão, arquivos e rotas ficam na mesma instância em memória da aba.
 * O transporte de upload só aceita PUTs previamente reservados nela.
 */
export const criarTransporteMockNoNavegador = (arquivos: ArquivosConteudo) => {
  let token: string | null = null;
  const cookie: CookieSessao = {
    ler: () => token,
    gravar: (novo) => {
      token = novo;
    },
  };
  // A aba não envia credenciais de API nem do provedor de vídeo.
  const { roteador, receberUpload } = criarMockComUpload(
    arquivos,
    cookie,
    () => null,
    () => null,
  );
  const cliente: ClienteContrato = createRouterClient(roteador, {
    context: { publicacaoParaIndexacao: null },
  });
  const enviarUpload = (
    { urlUpload, cabecalhosUpload }: PedirUrlUploadSaida,
    arquivo: Blob,
  ) =>
    receberUpload(
      new Request(urlUpload, {
        method: "PUT",
        headers: cabecalhosUpload,
        body: arquivo,
      }),
    );
  return { cliente, enviarUpload };
};

/** Recarregar a página volta ao estado inicial. */
export const criarClienteMockNoNavegador = (
  arquivos: ArquivosConteudo,
): ClienteContrato => criarTransporteMockNoNavegador(arquivos).cliente;
