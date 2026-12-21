import { useEffect, type ReactNode } from "react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";

import type { ClienteContrato } from "@mind/contrato";
import { CarregandoInicial } from "../componentes/esqueletos";
import { prepararInstalacao } from "../lib/instalacao";
import estilos from "../styles.css?url";

export const Route = createRootRouteWithContext<{
  obterCliente: () => Promise<ClienteContrato>;
}>()({
  beforeLoad: async ({ context }) => ({
    cliente: await context.obterCliente(),
  }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "theme-color", content: "#f6f6f9" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Trilhas" },
      { title: "Trilhas" },
    ],
    links: [
      { rel: "preconnect", href: "https://api.fontshare.com" },
      {
        rel: "stylesheet",
        href: "https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900&display=swap",
      },
      { rel: "stylesheet", href: estilos },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/icones/icone-192.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/icones/apple-touch-icon.png" },
    ],
  }),
  // Antes de existir área, só a marca no meio da tela.
  pendingComponent: CarregandoInicial,
  shellComponent: Documento,
  component: Raiz,
});

/** O app instalável: registra o service worker uma vez, já no navegador. */
function Raiz() {
  useEffect(() => prepararInstalacao(), []);
  return <Outlet />;
}

function Documento({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
