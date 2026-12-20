import { SaidaEventos } from "./saida";
import { criarMidiaMock, type AutorizarCatalogoMock } from "./midia";
import { criarRotasTutorMock, type FronteirasTutorMock } from "./tutor";
import { createRouterClient } from "@orpc/server";
import {
  chaveApiIdSchema,
  contrato,
  usuarioIdSchema,
  type ChaveApiCriada,
  type ChaveApiId,
  type ContextoAutenticado,
} from "@mind/contrato";

import {
  criarEstadoProgressoMock,
  criarRotasProgressoMock,
  type IntegracaoProgressoMock,
} from "./progresso";
import type { ResolvedorContextos } from "./contexto";
import { criarDefinidores } from "./contexto";
import { criarMockConteudo } from "./conteudo";
import { calcularDashboardMock } from "./metricas";
import { criarMockPrivacidade } from "./privacidade";
import { criarMockEmpresas, empresasIniciais } from "./empresas";

const empresaDoDashboard = (
  context: ContextoAutenticado,
  empresaFiltro: string | null,
) => {
  if (
    !context.papeis.includes("admin") &&
    !context.papeis.includes("plataforma")
  ) {
    return null;
  }
  if (context.papeis.includes("plataforma")) {
    return empresaFiltro === null ? context.empresaId : empresaFiltro;
  }
  if (empresaFiltro !== null && empresaFiltro !== context.empresaId) {
    return null;
  }
  return context.empresaId;
};

interface ContaMock {
  readonly email: string;
  readonly contexto: ContextoAutenticado;
  readonly senhaHash: string;
}

const hashSenha = async (senha: string) => {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(senha)),
  );
  return bytes.toHex();
};

const podeVerComoAluno = (contexto: ContextoAutenticado) =>
  contexto.papeis.includes("admin") || contexto.papeis.includes("plataforma");

const criarComposicaoMock = (
  inicial: ResolvedorContextos,
  contas: readonly ContaMock[],
  lerChaveApi: () => string | null,
  autorizarCatalogo: AutorizarCatalogoMock,
) => {
  const porEmail = new Map(
    contas.map((conta) => [conta.email.toLowerCase(), conta]),
  );
  let sessao: { contexto: ContextoAutenticado; modoAluno: boolean } | null =
    (() => {
      const contexto = inicial.autenticado();
      return contexto === null ? null : { contexto, modoAluno: false };
    })();
  const chaves = new Map<
    ChaveApiId,
    ChaveApiCriada & Pick<ContextoAutenticado, "empresaId">
  >();
  const resolver: ResolvedorContextos = {
    autenticado: () => {
      if (sessao === null) return null;
      return sessao.modoAluno
        ? { ...sessao.contexto, papeis: ["aluno"] }
        : sessao.contexto;
    },
    chaveApi: () => {
      const credencial = lerChaveApi();
      if (credencial === null) return null;
      const chave = [...chaves.values()].find(
        (item) => item.chave === credencial,
      );
      return chave === undefined
        ? null
        : { empresaId: chave.empresaId, escopos: chave.escopos };
    },
  };
  const { publica, autenticada, comChaveApi } = criarDefinidores(resolver);
  const rotas = contrato.identidade;
  const empresas = criarMockEmpresas(
    autenticada,
    new Map(empresasIniciais.map((empresa) => [empresa.id, empresa])),
  );
  const privacidade = criarMockPrivacidade(
    resolver,
    (entrada): Promise<null> =>
      createRouterClient(identidade).removerTitular(entrada),
    new SaidaEventos(),
  );
  const identidade = {
    cadastrarAluno: autenticada(rotas.cadastrarAluno).handler(
      async ({ input, context, errors }) => {
        if (!context.papeis.includes("admin")) throw errors.SEM_PERMISSAO();
        const email = input.email.toLowerCase();
        if (porEmail.has(email)) throw errors.CONFLITO();
        const usuarioId = usuarioIdSchema.parse(crypto.randomUUID());
        porEmail.set(email, {
          email,
          contexto: {
            usuarioId,
            empresaId: context.empresaId,
            papeis: ["aluno"],
          },
          senhaHash: await hashSenha(input.senha),
        });
        return { usuarioId };
      },
    ),
    removerTitular: autenticada(rotas.removerTitular).handler(
      async ({ input, context, errors }) => {
        if (!context.papeis.includes("plataforma"))
          throw errors.SEM_PERMISSAO();
        const decisao = await privacidade.resolverExclusao(
          context,
          input.pedidoId,
        );
        if (decisao.estado === "invalido") throw errors.SEM_PERMISSAO();
        if (decisao.estado === "ja_confirmado") return null;
        for (const [email, conta] of porEmail) {
          if (conta.contexto.usuarioId === decisao.usuarioId)
            porEmail.delete(email);
        }
        if (sessao?.contexto.usuarioId === decisao.usuarioId) sessao = null;
        return null;
      },
    ),
    entrar: publica(rotas.entrar).handler(async ({ input, errors }) => {
      const conta = porEmail.get(input.email.toLowerCase());
      if (
        conta === undefined ||
        conta.senhaHash !== (await hashSenha(input.senha))
      )
        throw errors.NAO_AUTENTICADO();
      sessao = { contexto: conta.contexto, modoAluno: false };
      return conta.contexto;
    }),
    sair: autenticada(rotas.sair).handler(() => {
      sessao = null;
      return null;
    }),
    sessaoAtual: autenticada(rotas.sessaoAtual).handler(
      ({ context }) => context,
    ),
    trocarSenha: autenticada(rotas.trocarSenha).handler(
      async ({ input, context, errors }) => {
        const conta = [...porEmail.values()].find(
          (item) => item.contexto.usuarioId === context.usuarioId,
        );
        if (
          conta === undefined ||
          conta.senhaHash !== (await hashSenha(input.senhaAtual))
        )
          throw errors.ENTRADA_INVALIDA();
        porEmail.set(conta.email.toLowerCase(), {
          ...conta,
          senhaHash: await hashSenha(input.novaSenha),
        });
        return null;
      },
    ),
    modoAlunoAtual: autenticada(rotas.modoAlunoAtual).handler(({ errors }) => {
      if (sessao === null) throw errors.NAO_AUTENTICADO();
      return { ativo: sessao.modoAluno };
    }),
    verComoAluno: autenticada(rotas.verComoAluno).handler(
      ({ input, errors }) => {
        if (sessao === null) throw errors.NAO_AUTENTICADO();
        if (!podeVerComoAluno(sessao.contexto)) throw errors.SEM_PERMISSAO();
        sessao.modoAluno = input.ativo;
        return input;
      },
    ),
    criarChaveApi: autenticada(rotas.criarChaveApi).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("admin")) throw errors.SEM_PERMISSAO();
        const criada = {
          ...input,
          id: chaveApiIdSchema.parse(crypto.randomUUID()),
          chave: crypto.randomUUID(),
        };
        chaves.set(criada.id, { ...criada, empresaId: context.empresaId });
        return criada;
      },
    ),
    listarChavesApi: autenticada(rotas.listarChavesApi).handler(
      ({ context, errors }) => {
        if (!context.papeis.includes("admin")) throw errors.SEM_PERMISSAO();
        return [...chaves.values()]
          .filter((item) => item.empresaId === context.empresaId)
          .map(({ id, nome, escopos }) => ({ id, nome, escopos }));
      },
    ),
    revogarChaveApi: autenticada(rotas.revogarChaveApi).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("admin")) throw errors.SEM_PERMISSAO();
        const chave = chaves.get(input.id);
        if (chave?.empresaId !== context.empresaId)
          throw errors.NAO_ENCONTRADO();
        chaves.delete(input.id);
        return null;
      },
    ),
    chaveApiAtual: comChaveApi(rotas.chaveApiAtual).handler(
      ({ context }) => context,
    ),
  };
  const router = {
    ...criarMockConteudo(autenticada, empresas.resolverPacote),
    privacidade: privacidade.router,
    identidade,
    metricas: {
      dashboard: autenticada(contrato.metricas.dashboard).handler(
        ({ input, context, errors }) => {
          const empresaId = empresaDoDashboard(context, input.empresaId);
          if (empresaId === null) {
            throw errors.SEM_PERMISSAO();
          }
          return calcularDashboardMock(
            empresaId,
            input,
            context.papeis.includes("plataforma"),
          );
        },
      ),
    },
    empresas: empresas.router,
    midia: criarMidiaMock(criarDefinidores(resolver), autorizarCatalogo),
  };
  return { router, resolver };
};

export const criarMockIntegrado = (
  ...args: Parameters<typeof criarComposicaoMock>
) => criarComposicaoMock(...args).router;

export const criarMockComProgresso = (
  composicao: Parameters<typeof criarComposicaoMock>,
  integracao: IntegracaoProgressoMock,
) => {
  const { router, resolver } = criarComposicaoMock(...composicao);
  return {
    ...router,
    progresso: criarRotasProgressoMock(
      criarDefinidores(resolver),
      criarEstadoProgressoMock(integracao),
    ),
  };
};

export type { FronteirasTutorMock } from "./tutor";
export type { AutorizarCatalogoMock } from "./midia";

export const criarMockComTutor = (
  composicao: Parameters<typeof criarComposicaoMock>,
  fronteiras: FronteirasTutorMock,
) => {
  const { router, resolver } = criarComposicaoMock(...composicao);
  return {
    ...router,
    tutor: criarRotasTutorMock(criarDefinidores(resolver), fronteiras),
  };
};

export type { ArquivosConteudo } from "./dados/catalogo";
export { criarClienteMockNoNavegador } from "./navegador";
export { criarMock, type CookieSessao, type RoteadorMock } from "./roteador";
