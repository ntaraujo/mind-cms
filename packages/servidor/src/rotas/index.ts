import { criarRotasBemEstar } from "../../modulos/bem-estar/rotas";
import { criarLeituraBemEstarLigado } from "../../modulos/configuracao/leitura-bem-estar";
import { criarRotasProgresso } from "../../modulos/progresso/rotas";
import { criarServicoProgresso } from "../../modulos/progresso/servico";
import {
  FalhaDependenciaProgresso,
  type DependenciasProgresso,
} from "../../modulos/progresso/dependencias";
import { criarRotasEmpresas } from "../../modulos/empresas/rotas";
import { consentiuTemasReflexao, contrato } from "@mind/contrato";
import {
  criarRotasAoVivo,
  type DependenciasAoVivo,
} from "../../modulos/eventos-ao-vivo/rotas";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import {
  criarRotasMidia,
  type DependenciasMidia,
} from "../../modulos/midia/rotas";

import { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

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
  qr: DependenciasAoVivo["qr"],
) => {
  const definidores = criarDefinidores(resolver);
  const { autenticada } = definidores;

  const executarDashboard: BancoComContexto["executar"] = (contexto, corpo) =>
    Effect.scoped(
      midia.abrirBanco.pipe(
        Effect.flatMap((banco) => banco.executar(contexto, corpo)),
      ),
    );

  const empresas = criarRotasEmpresas(autenticada, midia.abrirBanco);
  const clienteEmpresas = createRouterClient(empresas);
  const privacidade = criarRotasPrivacidade(
    resolver,
    executar,
    prazos,
    removerTitular,
  );
  const clientePrivacidade = createRouterClient(privacidade);
  return {
    configuracao: criarRotasConfiguracao(definidores, midia.abrirBanco),
    eventosAoVivo: criarRotasAoVivo(definidores, {
      banco: midia.abrirBanco,
      qr,
      // O pacote vem da rota pública de Empresas com a mesma sessão da chamada.
      resolverPacote: () =>
        Effect.tryPromise({
          try: async () => (await clienteEmpresas.configuracao()).pacote,
          catch: (cause) =>
            cause instanceof Error
              ? cause
              : new Error("Falha na leitura do pacote", { cause }),
        }),
    }),
    privacidade,
    bemEstar: criarRotasBemEstar(
      definidores,
      midia.abrirBanco,
      criarLeituraBemEstarLigado(midia.abrirBanco),
      clientePrivacidade.minhaPrivacidade,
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
    midia: criarRotasMidia(autenticada, midia),
  };
};

/** Composição de Progresso sem duplicar a rota pública de Privacidade. */
export const criarRouterComProgresso = (
  resolver: ResolvedorContextos,
  banco: BancoComContexto,
  dependencias: Omit<
    DependenciasProgresso,
    "mascararTexto" | "consentiuTemasReflexao"
  >,
  ...base: Parameters<typeof criarRouter> extends [unknown, ...infer Restante]
    ? Restante
    : never
) => {
  const router = criarRouter(resolver, ...base);
  const privacidade = createRouterClient(router.privacidade);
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
    ),
  };
};
