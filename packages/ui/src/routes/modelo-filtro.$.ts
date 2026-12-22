import { createFileRoute } from "@tanstack/react-router";

import {
  CAMINHO_FILTRO,
  MODELO_FILTRO,
  REVISAO_FILTRO,
} from "../privacidade/protocolo";

const origem = `https://huggingface.co/${MODELO_FILTRO}/resolve/${REVISAO_FILTRO}`;
const arquivos = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/model_quantized.onnx",
];

export const Route = createFileRoute("/modelo-filtro/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { pathname } = new URL(request.url);
        const arquivo = arquivos.find(
          (nome) => pathname === `${CAMINHO_FILTRO}${MODELO_FILTRO}/${nome}`,
        );
        if (arquivo === undefined) return new Response(null, { status: 404 });

        const resposta = await fetch(`${origem}/${arquivo}`, {
          signal: AbortSignal.any([
            request.signal,
            AbortSignal.timeout(600_000),
          ]),
        });
        if (!resposta.ok)
          return new Response(null, { status: resposta.status });

        const headers = new Headers({
          "Cache-Control": "public, max-age=31536000, immutable",
          "Content-Type": arquivo.endsWith(".onnx")
            ? "application/octet-stream"
            : "application/json",
          "X-Content-Type-Options": "nosniff",
          Link: `<https://huggingface.co/${MODELO_FILTRO}/tree/${REVISAO_FILTRO}>; rel="via", <https://huggingface.co/Davlan/bert-base-multilingual-cased-ner-hrl>; rel="original", <https://spdx.org/licenses/AFL-3.0.html>; rel="license"`,
        });
        const tamanho = resposta.headers.get("content-length");
        if (tamanho !== null && !resposta.headers.has("content-encoding")) {
          headers.set("Content-Length", tamanho);
        }
        return new Response(resposta.body, { headers });
      },
    },
  },
});
