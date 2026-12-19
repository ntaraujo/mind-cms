import { contrato } from "@mind/contrato";

import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import { criarServicoProgresso } from "../../modulos/progresso/servico";
import type { DependenciasProgresso } from "../../modulos/progresso/dependencias";
import type { BancoComContexto } from "../banco/servico";
import { criarDefinidores, type ResolvedorContextos } from "./contexto";

export const criarRouter = (resolver: ResolvedorContextos) => {
  const { autenticada } = criarDefinidores(resolver);

  return {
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

/** Composição real: exige banco, catálogo, identidade, Privacidade e configuração explícitos. */
export const criarRouterComProgresso = (
  resolver: ResolvedorContextos,
  banco: BancoComContexto,
  dependencias: DependenciasProgresso,
) => ({
  ...criarRouter(resolver),
  progresso: criarRotasProgresso(
    criarDefinidores(resolver),
    banco,
    criarServicoProgresso(dependencias),
  ),
});
