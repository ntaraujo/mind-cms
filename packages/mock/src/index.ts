import {
  contrato,
  type RemoverTitularCliente,
  type ContextoAutenticado,
} from "@mind/contrato";

import { criarMockConfiguracao } from "./configuracao";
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
import { criarMockPrivacidade } from "./privacidade";

const removerTitularNaoIntegrado: RemoverTitularCliente = () =>
  Promise.reject(
    new Error(
      "O contrato de remoção de Identidade ainda não está integrado neste mock",
    ),
  );

export const criarMock = (
  resolver: ResolvedorContextos,
  autorizarCatalogo: AutorizarCatalogoMock,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  return {
    configuracao: criarMockConfiguracao(definidores),
    privacidade: criarMockPrivacidade(resolver, removerTitularNaoIntegrado),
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
