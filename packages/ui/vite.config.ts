import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 3000 },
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
