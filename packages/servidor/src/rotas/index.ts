import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";
import { createRouterClient } from "@orpc/server";
import { verificarPedidoExclusao } from "../../modulos/privacidade/pedidos";
import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { ContextoAutenticado } from "@mind/contrato";
import {
  criarBordaIdentidade,
  rotasIdentidade,
} from "../../modulos/identidade/rotas";

import { criarRotasTutor } from "../../modulos/tutor/rotas";
import { criarRotasPrivacidade } from "../../modulos/privacidade/rotas";
import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import { criarServicoProgresso } from "../../modulos/progresso/servico";
import type { DependenciasProgresso } from "../../modulos/progresso/dependencias";
import { criarRotaDashboard } from "../../modulos/metricas/rota";
import type { BancoComContexto } from "../banco/servico";
import {
  criarRotasConteudo,
  type DependenciasConteudo,
} from "../../modulos/conteudo/rotas";
import { criarDefinidores } from "./contexto";

import type { PublicadorEventos } from "../eventos/publicador";

export const criarRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  conteudo: DependenciasConteudo,
  executar: BancoComContexto["executar"],
  executarPrivacidade: Parameters<typeof criarRotasPrivacidade>[1],
  prazos: Parameters<typeof criarRotasPrivacidade>[2],
  midia: DependenciasMidia,
) => {
  const identidade = rotasIdentidade(
    borda,
    publicador,
    (contexto, pedidoId) =>
      executarPrivacidade(verificarPedidoExclusao(contexto, pedidoId)),
    autorizar,
  );
  const clienteIdentidade = createRouterClient(identidade);
  const { autenticada } = criarDefinidores(borda.resolver);
  return {
    empresas: criarRotasEmpresas(autenticada, conteudo.abrirBanco),
    privacidade: criarRotasPrivacidade(
      borda.resolver,
      executarPrivacidade,
      prazos,
      clienteIdentidade.removerTitular,
    ),
    metricas: { dashboard: criarRotaDashboard(autenticada, executar) },
    ...criarRotasConteudo(autenticada, conteudo),
    identidade,
    midia: criarRotasMidia(autenticada, midia),
  };
};

/** Composição real: exige as portas públicas e a configuração de Progresso. */
export const criarRouterComProgresso = (
  composicao: Parameters<typeof criarRouter>,
  banco: BancoComContexto,
  dependencias: DependenciasProgresso,
) => ({
  ...criarRouter(...composicao),
  progresso: criarRotasProgresso(
    criarDefinidores(composicao[0].resolver),
    banco,
    criarServicoProgresso(dependencias),
  ),
});

export const criarRouterComTutor = (
  composicao: Parameters<typeof criarRouter>,
  env: Parameters<typeof criarRotasTutor>[1],
  fronteiras: Parameters<typeof criarRotasTutor>[2],
) => ({
  ...criarRouter(...composicao),
  tutor: criarRotasTutor(
    criarDefinidores(composicao[0].resolver),
    env,
    fronteiras,
  ),
});
