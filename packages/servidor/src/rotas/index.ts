import { contrato, type ClienteContrato } from "@mind/contrato";
import type { ProtecaoWebhook } from "../../modulos/integracoes/segredo";
import { criarRotasIntegracoes } from "../../modulos/integracoes/rotas";
import type { DependenciasAoVivo } from "../../modulos/eventos-ao-vivo/rotas";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import type { DependenciasMidia } from "../../modulos/midia/rotas";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { comporRotasCatalogo } from "./catalogo";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (
  resolver: ResolvedorContextos,
  executar: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  removerTitular: Parameters<typeof criarRotasPrivacidade>[3],
  midia: DependenciasMidia,
  qr: DependenciasAoVivo["qr"],
  protecaoWebhook: ProtecaoWebhook,
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  const executarDashboard: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      midia.abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  const catalogo = comporRotasCatalogo(definidores, midia, qr);
  const clienteEmpresas: ClienteContrato["empresas"] = createRouterClient(
    catalogo.empresas,
  );
  return {
    ...catalogo,
    integracoes: criarRotasIntegracoes(
      definidores,
      midia.abrirBanco,
      protecaoWebhook,
    ),
    configuracao: criarRotasConfiguracao(definidores, midia.abrirBanco),
    privacidade: criarRotasPrivacidade(
      resolver,
      executar,
      prazos,
      removerTitular,
      (empresaId) =>
        Effect.tryPromise({
          try: async () =>
            (await clienteEmpresas.listar()).some(({ id }) => id === empresaId),
          catch: (cause) =>
            cause instanceof Error
              ? cause
              : new Error("Falha na consulta de empresa para auditoria", {
                  cause,
                }),
        }),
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
  };
};
