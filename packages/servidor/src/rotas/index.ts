import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import {
  type ClienteContrato,
  type ContextoAutenticado,
  type EmpresaId,
} from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import {
  type criarBordaIdentidade,
  rotasIdentidade,
} from "../../modulos/identidade/rotas";
import { verificarPedidoExclusao } from "../../modulos/privacidade/pedidos";
import type { ProtecaoWebhook } from "../../modulos/integracoes/segredo";
import { criarRotasIntegracoes } from "../../modulos/integracoes/rotas";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { Effect } from "effect";
import { criarRotasConteudo } from "../../modulos/conteudo/rotas";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import type {
  PublicadorEventos,
  ReceptorDesfecho,
} from "../eventos/publicador";
import { criarDefinidores } from "./contexto";

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  executar: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  midia: DependenciasMidia,
  qr: DependenciasAoVivo["qr"],
  protecaoWebhook: ProtecaoWebhook,
) => {
  const definidores = criarDefinidores(borda.resolver);
  const { autenticada } = definidores;
  const identidade = rotasIdentidade(
    borda,
    publicador,
    receber,
    (contexto, pedidoId) =>
      executar(verificarPedidoExclusao(contexto, pedidoId)),
    autorizar,
  );
  const clienteIdentidade = createRouterClient(identidade);

  const executarDashboard: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      midia.abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  const resolverPacote: Parameters<
    typeof criarRotasConteudo
  >[1]["resolverPacote"] = (contexto) => {
    // Conteúdo e Eventos usam a operação pública de Empresas com o contexto da sessão.
    const { autenticada } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
      servico: () => null,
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
    }),
    integracoes: criarRotasIntegracoes(
      definidores,
      midia.abrirBanco,
      protecaoWebhook,
    ),
    configuracao: criarRotasConfiguracao(definidores, midia.abrirBanco),
    eventosAoVivo,
    privacidade: criarRotasPrivacidade(
      borda.resolver,
      executar,
      prazos,
      clienteIdentidade.removerTitular,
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
    identidade,
    empresas,
    midia: rotasMidia,
  };
};
