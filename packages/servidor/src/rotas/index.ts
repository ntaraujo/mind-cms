import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { ContextoAutenticado } from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import {
  type criarBordaIdentidade,
  rotasIdentidade,
} from "../../modulos/identidade/rotas";
import { verificarPedidoExclusao } from "../../modulos/privacidade/pedidos";
import { Effect } from "effect";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import type { PublicadorEventos } from "../eventos/publicador";
import { criarDefinidores } from "./contexto";

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  executar: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  midia: DependenciasMidia,
) => {
  const { autenticada } = criarDefinidores(borda.resolver);
  const identidade = rotasIdentidade(
    borda,
    publicador,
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

  return {
    privacidade: criarRotasPrivacidade(
      borda.resolver,
      executar,
      prazos,
      clienteIdentidade.removerTitular,
    ),
    metricas: { dashboard: criarRotaDashboard(autenticada, executarDashboard) },
    identidade,
    empresas: criarRotasEmpresas(autenticada, midia.abrirBanco),
    midia: criarRotasMidia(autenticada, midia),
  };
};
