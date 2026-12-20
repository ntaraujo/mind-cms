import { contrato, type ContextoAutenticado } from "@mind/contrato";

import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMidiaMock, type AutorizarCatalogoMock } from "./midia";
import { calcularDashboardMock } from "./metricas";

const empresaDoDashboard = (
  context: ContextoAutenticado,
  empresaFiltro: string | null,
) => {
  if (
    !context.papeis.includes("admin") &&
    !context.papeis.includes("plataforma")
  ) {
    return null;
  }
  if (context.papeis.includes("plataforma")) {
    return empresaFiltro === null ? context.empresaId : empresaFiltro;
  }
  if (empresaFiltro !== null && empresaFiltro !== context.empresaId) {
    return null;
  }
  return context.empresaId;
};
import { criarMockEmpresas } from "./empresas";

export const criarMock = (
  resolver: ResolvedorContextos,
  autorizarCatalogo: AutorizarCatalogoMock,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    identidade: {
      sessaoAtual: autenticada(contrato.identidade.sessaoAtual).handler(
        ({ context }) => ({
          usuarioId: context.usuarioId,
          empresaId: context.empresaId,
          papeis: context.papeis,
        }),
      ),
    },
    metricas: {
      dashboard: autenticada(contrato.metricas.dashboard).handler(
        ({ input, context, errors }) => {
          const empresaId = empresaDoDashboard(context, input.empresaId);
          if (empresaId === null) {
            throw errors.SEM_PERMISSAO();
          }
          return calcularDashboardMock(
            empresaId,
            input,
            context.papeis.includes("plataforma"),
          );
        },
      ),
    },
    empresas: criarMockEmpresas(autenticada),
    midia: criarMidiaMock(definidores, autorizarCatalogo),
  };
};
