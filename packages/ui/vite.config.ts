import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Endereços de túnel de demonstração (Cloudflare Quick Tunnel).
const allowedHosts = [".trycloudflare.com"];

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 3000, allowedHosts },
  preview: { port: 4173, allowedHosts },
  plugins: [tailwindcss(), tanstackStart(), viteReact()],
});
