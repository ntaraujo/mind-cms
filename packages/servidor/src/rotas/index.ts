import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import { contrato } from "@mind/contrato";
import { Effect } from "effect";
import { createRouterClient } from "@orpc/server";
import { criarRotasConteudo } from "../../modulos/conteudo/rotas";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  executar: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  removerTitular: Parameters<typeof criarRotasPrivacidade>[3],
  midia: DependenciasMidia,
) => {
  const { autenticada } = criarDefinidores(resolver);

  const executarDashboard: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      midia.abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  const resolverPacote: Parameters<
    typeof criarRotasConteudo
  >[1]["resolverPacote"] = (contexto) => {
    // Conteúdo conhece só a operação pública de Empresas; a empresa vem da sessão.
    const { autenticada } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
    });
    const empresas = createRouterClient(
      criarRotasEmpresas(autenticada, midia.abrirBanco),
    );
    return Effect.tryPromise({
      try: async () => (await empresas.configuracao()).pacote,
      catch: (cause) =>
        cause instanceof Error
          ? cause
          : new Error("Falha na leitura do pacote de Empresas", { cause }),
    });
  };
  return {
    ...criarRotasConteudo(autenticada, {
      abrirBanco: midia.abrirBanco,
      resolverPacote,
    }),
    privacidade: criarRotasPrivacidade(
      resolver,
      executar,
      prazos,
      removerTitular,
    ),
    metricas: { dashboard: criarRotaDashboard(autenticada, executarDashboard) },
    identidade: {
      sessaoAtual: autenticada(contrato.identidade.sessaoAtual).handler(
        ({ context }) => ({
          usuarioId: context.usuarioId,
          empresaId: context.empresaId,
          papeis: context.papeis,
        }),
      ),
    },
    empresas: criarRotasEmpresas(autenticada, midia.abrirBanco),
    midia: criarRotasMidia(autenticada, midia),
  };
};
