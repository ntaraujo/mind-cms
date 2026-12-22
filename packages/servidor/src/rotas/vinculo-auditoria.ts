import { createRouterClient } from "@orpc/server";

import { criarRotaVinculoReal } from "../../modulos/identidade/rotas-vinculo-servico";
import { criarRotaAuditoriaServico } from "../../modulos/privacidade/rotas";
import type { TransacaoComContexto } from "../banco/servico";
import { criarDefinidoresInternos, type ResolvedorContextos } from "./contexto";

export const criarRotaVinculoAuditada = (
  resolver: ResolvedorContextos,
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  executarAuditoria: Parameters<typeof criarRotaAuditoriaServico>[1],
  provaVinculo: Parameters<typeof criarRotaVinculoReal>[3],
) => {
  const auditoria = criarRotaAuditoriaServico(resolver, executarAuditoria);
  return criarRotaVinculoReal(
    criarDefinidoresInternos(resolver),
    transacaoDaCapacidade,
    (contexto) => createRouterClient(auditoria, { context: contexto }),
    provaVinculo,
  );
};
