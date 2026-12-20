import { criarLeitorProgressoAdmin } from "../../modulos/progresso/administracao";
import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import { criarServicoProgresso } from "../../modulos/progresso/servico";
import {
  FalhaDependenciaProgresso,
  type DependenciasProgresso,
} from "../../modulos/progresso/dependencias";
import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import type { ProtecaoWebhook } from "../../modulos/integracoes/segredo";
import { criarRotasIntegracoes } from "../../modulos/integracoes/rotas";
import {
  consentiuTemasReflexao,
  contrato,
  type AlunoPertenceAMinhaEmpresaCliente,
  type ClienteContrato,
  type EmpresaId,
} from "@mind/contrato";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { createRouterClient } from "@orpc/server";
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
import { criarDefinidores, type ResolvedorContextos } from "./contexto";
import { criarCatalogoProgresso } from "./catalogo-progresso";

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

  const resolverPacote: Parameters<
    typeof criarRotasConteudo
  >[1]["resolverPacote"] = (contexto) => {
    // Conteúdo e Eventos usam a operação pública de Empresas com o contexto da sessão.
    const { autenticada } = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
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

/** Composição de Progresso sem duplicar a rota pública de Privacidade. */
export const criarRouterComProgresso = (
  resolver: ResolvedorContextos,
  banco: BancoComContexto,
  dependencias: Omit<
    DependenciasProgresso,
    | "cursos"
    | "curso"
    | "aula"
    | "jornada"
    | "mascararTexto"
    | "consentiuTemasReflexao"
    | "configuracao"
  >,
  alunoPertenceAMinhaEmpresa: AlunoPertenceAMinhaEmpresaCliente,
  ...base: Parameters<typeof criarRouter> extends [unknown, ...infer Restante]
    ? Restante
    : never
) => {
  const router = criarRouter(resolver, ...base);
  const privacidade = createRouterClient(router.privacidade);
  const configuracao = createRouterClient(router.configuracao);
  const catalogo = criarCatalogoProgresso(() =>
    createRouterClient(router.conteudo),
  );
  const lerConfiguracao = () =>
    Effect.tryPromise({
      try: async () => {
        const { limiteConclusaoVideo, metaSemanalPadrao } =
          await configuracao.minhaConfiguracao({});
        return { limiteConclusaoVideo, metaSemanalPadrao };
      },
      catch: (causa) =>
        new FalhaDependenciaProgresso({
          operacao: "ler minha configuração",
          causa:
            causa instanceof Error
              ? causa
              : new Error("Resposta inesperada do contrato", { cause: causa }),
        }),
    });
  const falhaDaPrivacidade = <Causa>(operacao: string, causa: Causa) =>
    new FalhaDependenciaProgresso({
      operacao,
      causa:
        causa instanceof Error
          ? causa
          : new Error("Resposta inesperada do contrato", { cause: causa }),
    });
  return {
    ...router,
    progresso: criarRotasProgresso(
      criarDefinidores(resolver),
      banco,
      criarServicoProgresso({
        ...dependencias,
        ...catalogo,
        configuracao: lerConfiguracao,
        mascararTexto: (_contexto, texto) =>
          Effect.tryPromise({
            try: async () => (await privacidade.mascararTexto({ texto })).texto,
            catch: (causa) => falhaDaPrivacidade("mascarar reflexão", causa),
          }),
        consentiuTemasReflexao: () =>
          Effect.tryPromise({
            try: async () =>
              consentiuTemasReflexao(
                (await privacidade.minhaPrivacidade()).consentimentos,
              ),
            catch: (causa) =>
              falhaDaPrivacidade(
                "consultar consentimento para temas de reflexão",
                causa,
              ),
          }),
      }),
      criarLeitorProgressoAdmin(alunoPertenceAMinhaEmpresa, catalogo.cursos),
    ),
  };
};
