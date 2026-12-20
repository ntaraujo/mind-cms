import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import {
  contrato,
  type ClienteContrato,
  type ContextoAutenticado,
  type EmpresaId,
} from "@mind/contrato";
import type { ProtecaoWebhook } from "../../modulos/integracoes/segredo";
import { criarRotasIntegracoes } from "../../modulos/integracoes/rotas";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";
import { criarRotasConteudo } from "../../modulos/conteudo/rotas";

import { criarRotasTutor } from "../../modulos/tutor/rotas";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarResolvedorPacote =
  (abrirBanco: DependenciasMidia["abrirBanco"]) =>
  (contexto: ContextoAutenticado) => {
    const { autenticada } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
    });
    const empresas = createRouterClient(
      criarRotasEmpresas(autenticada, abrirBanco),
    );
    return Effect.tryPromise({
      try: async () => (await empresas.configuracao()).pacote,
      catch: (cause) =>
        cause instanceof Error
          ? cause
          : new Error("Falha na leitura do pacote de Empresas", { cause }),
    });
  };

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

  const resolverPacote = criarResolvedorPacote(midia.abrirBanco);
  const empresas = criarRotasEmpresas(autenticada, midia.abrirBanco);
  const clienteEmpresas: ClienteContrato["empresas"] =
    createRouterClient(empresas);
  const resolverEmpresa = (empresaId: EmpresaId) =>
    Effect.tryPromise({
      try: () => clienteEmpresas.existe({ empresaId }),
      catch: (cause) =>
        new Error("Falha na consulta da empresa selecionada", { cause }),
    });
  const rotasMidia = criarRotasMidia(autenticada, midia, resolverEmpresa);
  const clienteMidia = createRouterClient(rotasMidia);
  const eventosAoVivo = criarRotasAoVivo(definidores, {
    banco: midia.abrirBanco,
    qr,
    resolverEmpresa,
    resolverPacote,
    verificarGravacao: (entrada) =>
      Effect.tryPromise({
        try: () => clienteMidia.verificarGravacao(entrada),
        catch: (cause) =>
          cause instanceof Error
            ? cause
            : new Error("Falha ao confirmar gravação em Mídia", { cause }),
      }),
  });
  return {
    ...criarRotasConteudo(autenticada, {
      abrirBanco: midia.abrirBanco,
      resolverPacote,
      eventos: createRouterClient(eventosAoVivo),
    }),
    integracoes: criarRotasIntegracoes(
      definidores,
      midia.abrirBanco,
      protecaoWebhook,
    ),
    configuracao: criarRotasConfiguracao(definidores, midia.abrirBanco),
    eventosAoVivo,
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
    empresas,
    midia: rotasMidia,
  };
};

/**
 * A ligação do Tutor só existe na composição que oferece privacidade, pacote
 * e retenção pelas fronteiras reais. A base isolada não simula esses serviços.
 */
export const criarRouterComTutor = (
  base: Parameters<typeof criarRouter>,
  env: Parameters<typeof criarRotasTutor>[1],
  fronteiras: Parameters<typeof criarRotasTutor>[2],
) => ({
  ...criarRouter(...base),
  tutor: criarRotasTutor(criarDefinidores(base[0]), env, fronteiras),
});
