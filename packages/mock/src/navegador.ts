import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import type { ClienteContrato, PedirUrlUploadSaida } from "@mind/contrato";

import type { ArquivosConteudo } from "./dados/catalogo";
import {
  criarMockComUpload,
  type CookieSessao,
  type DemonstracaoMock,
} from "./roteador";

/**
 * Sessão, arquivos e rotas ficam na mesma instância em memória da aba.
 * O transporte de upload só aceita PUTs previamente reservados nela.
 */
const criarTransporte = (
  arquivos: ArquivosConteudo,
  demonstracao: DemonstracaoMock,
) =>
  Effect.gen(function* () {
    let token: string | null = null;
    const cookie: CookieSessao = {
      ler: () => token,
      gravar: (novo) =>
        Effect.sync(() => {
          token = novo;
        }),
    };
    // A aba não envia credenciais de API nem do provedor de vídeo.
    const { roteador, receberUpload } = yield* criarMockComUpload(
      arquivos,
      demonstracao,
      cookie,
      () => null,
      () => null,
      window.location.origin,
      "navegador",
      (caminho, signal) =>
        fetch(new URL(caminho, window.location.origin), {
          signal,
          credentials: "omit",
        }),
    );
    const cliente: ClienteContrato = createRouterClient(roteador, {
      context: { capacidadeServico: null },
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
  });

/** Fronteira com a UI, que não usa Effect e recebe o transporte numa Promise. */
export const criarTransporteMockNoNavegador = (
  ...entrada: Parameters<typeof criarTransporte>
) => Effect.runPromise(criarTransporte(...entrada));

/** Recarregar a página volta ao estado inicial. */
export const criarClienteMockNoNavegador = (
  ...entrada: Parameters<typeof criarTransporte>
) =>
  Effect.runPromise(
    Effect.map(criarTransporte(...entrada), ({ cliente }) => cliente),
  );
