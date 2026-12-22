import { createRouterClient } from "@orpc/server";
import { criarRotasConfiguracaoPorFato } from "../../modulos/configuracao/rotas-servico";
import { criarRotasConteudoPorFato } from "../../modulos/conteudo/fato-servico";

import { criarRotaPacoteVigentePorFato } from "../../modulos/empresas/rotas-servico";
import { criarRotaAuditoriaServico } from "../../modulos/privacidade/rotas";
import { criarRotasPrivacidadePorFato } from "../../modulos/privacidade/fato-servico";
import { criarRotasProgressoPorFato } from "../../modulos/progresso/fato-servico";
import type { ExecutarComoServico } from "../eventos/consumidor";
import { criarDefinidoresInternos, type ResolvedorContextos } from "./contexto";
import { criarRotaVinculoAuditada } from "./vinculo-auditoria";

export const criarClientesServicoDaTentativa = (
  autorizacao: Parameters<Parameters<ExecutarComoServico>[1]>[0],
  resolver: ResolvedorContextos,
  executarAuditoria: Parameters<typeof criarRotaAuditoriaServico>[1],
) => {
  const resolvedorTentativa = {
    ...resolver,
    servico: autorizacao.autenticar,
  };
  const auditoria = criarRotaAuditoriaServico(
    resolvedorTentativa,
    executarAuditoria,
  );
  const vinculo = criarRotaVinculoAuditada(
    resolvedorTentativa,
    autorizacao.transacaoDaCapacidade,
    executarAuditoria,
    autorizacao.provaVinculo,
  );
  const { comServico } = criarDefinidoresInternos(resolvedorTentativa);
  const privacidade = criarRotasPrivacidadePorFato(
    comServico,
    autorizacao.transacaoDaCapacidade,
    (context) => createRouterClient(auditoria, { context }),
  );
  const progresso = criarRotasProgressoPorFato(
    comServico,
    autorizacao.transacaoDaCapacidade,
    (context) => createRouterClient(vinculo, { context }),
    (context) => createRouterClient(auditoria, { context }),
  );
  const pacote = criarRotaPacoteVigentePorFato(
    comServico,
    autorizacao.transacaoDaCapacidade,
    (contexto) => createRouterClient(vinculo, { context: contexto }),
    (contexto) => createRouterClient(auditoria, { context: contexto }),
  );

  const conteudo = criarRotasConteudoPorFato(
    comServico,
    autorizacao.transacaoDaCapacidade,
    (context) => createRouterClient(pacote, { context }),
    (context) => createRouterClient(auditoria, { context }),
  );
  const configuracao = criarRotasConfiguracaoPorFato(
    comServico,
    autorizacao.transacaoDaCapacidade,
    (context) => createRouterClient(vinculo, { context }),
    (context) => createRouterClient(auditoria, { context }),
  );
  return {
    configuracao: createRouterClient(configuracao, {
      context: autorizacao.contexto,
    }),
    conteudo: createRouterClient(conteudo, { context: autorizacao.contexto }),
    progresso: createRouterClient(progresso, { context: autorizacao.contexto }),
    privacidade: createRouterClient(privacidade, {
      context: autorizacao.contexto,
    }),
    auditoria: createRouterClient(auditoria, { context: autorizacao.contexto }),
    vinculo: createRouterClient(vinculo, { context: autorizacao.contexto }),
    pacote: createRouterClient(pacote, { context: autorizacao.contexto }),
  };
};
