import { createRouter } from "@tanstack/react-router";

import { criarConclusoesAula } from "./componentes/conclusao-aula";
import { EsqueletoGenerico } from "./componentes/esqueletos";
import { TelaErro, TelaNaoEncontrada } from "./componentes/estados";
import { criarTransporte } from "./contrato/cliente";
import { criarCursosCriados } from "./lib/cursos-criados";
import { criarFilaProgressoVideo } from "./lib/progresso-video";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  let transporte: ReturnType<typeof criarTransporte> | null = null;
  return createRouter({
    routeTree,
    context: {
      filaProgressoVideo: criarFilaProgressoVideo(),
      conclusoesAula: criarConclusoesAula(),
      cursosCriados: criarCursosCriados(),
      obterTransporte: () => {
        if (transporte === null) transporte = criarTransporte();
        return transporte;
      },
    },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPendingMs: 150,
    defaultPendingComponent: EsqueletoGenerico,
    defaultErrorComponent: TelaErro,
    defaultNotFoundComponent: TelaNaoEncontrada,
  });
};

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
