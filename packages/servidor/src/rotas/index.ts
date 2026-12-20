import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import { criarServicoProgresso } from "../../modulos/progresso/servico";
import type { DependenciasProgresso } from "../../modulos/progresso/dependencias";
import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import { contrato } from "@mind/contrato";
import { Effect } from "effect";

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

  return {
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

/** Composição de Progresso com portas obrigatórias; não muda o Worker base. */
export const criarRouterComProgresso = (
  resolver: ResolvedorContextos,
  banco: BancoComContexto,
  dependencias: DependenciasProgresso,
  ...base: Parameters<typeof criarRouter> extends [unknown, ...infer Restante]
    ? Restante
    : never
) => ({
  ...criarRouter(resolver, ...base),
  progresso: criarRotasProgresso(
    criarDefinidores(resolver),
    banco,
    criarServicoProgresso(dependencias),
  ),
});
