import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Endereços de túnel de demonstração (Cloudflare Quick Tunnel).
const allowedHosts = [".trycloudflare.com"];

export default defineConfig({
  server: { port: 3000, allowedHosts },
  preview: { port: 4173, allowedHosts },
  plugins: [
    tailwindcss(),
    tanstackStart({
      spa: { enabled: true, prerender: { outputPath: "/index.html" } },
    }),
    viteReact(),
  ],
});
