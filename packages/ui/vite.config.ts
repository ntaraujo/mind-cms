import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  defaultClientConditions,
  defineConfig,
  searchForWorkspaceRoot,
} from "vite";

const servidor = createRequire(
  new URL("../servidor/package.json", import.meta.url),
);

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    // O onnxruntime-web, por padrão, embute no pacote o runtime asyncify
    // (26 MB, só para WebGPU), que passa do limite de 25 MiB por arquivo dos
    // assets da Cloudflare. Com esta condição ele usa a versão que busca o
    // runtime só pelos caminhos de env.backends.onnx.wasm.wasmPaths, que o
    // filtro.worker.ts aponta para a variante simples (14 MB).
    conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions],
  },
  server: {
    port: 3000,
    fs: {
      allow: [
        searchForWorkspaceRoot(import.meta.dirname),
        servidor.resolve("@resvg/resvg-wasm/index_bg.wasm"),
      ],
    },
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      // Sem `// @ts-nocheck`: a árvore de rotas gerada passa pelo typecheck
      // como o resto do código.
      router: {
        quoteStyle: "double",
        semicolons: true,
        routeTreeFileHeader: [
          "/* Gerado pelo TanStack Router a partir de src/routes. Não editar. */",
        ],
      },
    }),
    viteReact(),
  ],
});
