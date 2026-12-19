import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";
import { Effect } from "effect";
import { createRouterClient, ORPCError } from "@orpc/server";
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
import {
  PacoteConteudoIndisponivel,
  type ResolverPacoteConteudo,
} from "../../modulos/conteudo/leitura";
import {
  criarFronteirasTutor,
  type LerConfiguracaoEmpresa,
} from "../composicao-tutor";

import type { PublicadorEventos } from "../eventos/publicador";

/** Composição local da mesma operação oRPC disponível por HTTP, sem escolher outra empresa. */
export const criarComposicaoCatalogo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  abrirBanco: DependenciasConteudo["abrirBanco"],
) => {
  const empresas = criarRotasEmpresas(autenticada, abrirBanco);
  const clienteEmpresas = createRouterClient(empresas);
  const lerConfiguracaoEmpresa: LerConfiguracaoEmpresa = () =>
    Effect.tryPromise({
      try: () => clienteEmpresas.configuracao(),
      catch: (cause) =>
        cause instanceof Error
          ? cause
          : new Error("Falha na leitura da configuração da empresa", { cause }),
    });
  const resolverPacote: ResolverPacoteConteudo = () =>
    lerConfiguracaoEmpresa().pipe(
      Effect.map(({ pacote }) => pacote),
      Effect.mapError((cause) =>
        cause instanceof ORPCError &&
        (cause.code === "NAO_ENCONTRADO" || cause.code === "SEM_PERMISSAO")
          ? new PacoteConteudoIndisponivel({ cause })
          : cause,
      ),
    );
  return {
    rotasCatalogo: {
      empresas,
      ...criarRotasConteudo(autenticada, { abrirBanco, resolverPacote }),
    },
    lerConfiguracaoEmpresa,
    resolverPacote,
  };
};

const criarComposicaoRouter = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  abrirBanco: DependenciasConteudo["abrirBanco"],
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
  const { rotasCatalogo, resolverPacote, lerConfiguracaoEmpresa } =
    criarComposicaoCatalogo(autenticada, abrirBanco);
  const router = {
    ...rotasCatalogo,
    privacidade: criarRotasPrivacidade(
      borda.resolver,
      executarPrivacidade,
      prazos,
      clienteIdentidade.removerTitular,
    ),
    metricas: { dashboard: criarRotaDashboard(autenticada, executar) },
    identidade,
    midia: criarRotasMidia(autenticada, midia),
  };
  return { router, abrirBanco, resolverPacote, lerConfiguracaoEmpresa };
};

export const criarRouter = (
  ...composicao: Parameters<typeof criarComposicaoRouter>
) => criarComposicaoRouter(...composicao).router;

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
) => {
  const { router, abrirBanco, resolverPacote, lerConfiguracaoEmpresa } =
    criarComposicaoRouter(...composicao);
  return {
    ...router,
    tutor: criarRotasTutor(
      criarDefinidores(composicao[0].resolver),
      env,
      criarFronteirasTutor(abrirBanco, resolverPacote, lerConfiguracaoEmpresa),
    ),
  };
};
