import {
  contrato,
  errosBase,
  type ContextoAutenticado,
  type PedidoTitularId,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { APIError } from "better-auth";
import { Effect } from "effect";

import {
  publicarEventosPosCommit,
  type PublicadorEventos,
} from "../../src/eventos/publicador";

import {
  criarDefinidores,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import { type criarOperacoesIdentidade, type ErroIdentidade } from "./auth";

export const executarIdentidade = <A>(
  efeito: Effect.Effect<A, ErroIdentidade>,
) =>
  Effect.runPromise(
    Effect.matchEffect(efeito, {
      onSuccess: (valor) => Effect.succeed(valor),
      onFailure: (erro) =>
        Effect.sync(() => {
          const { causa } = erro;
          if (causa instanceof APIError) {
            switch (causa.statusCode) {
              case 400:
                if (
                  causa.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
                ) {
                  throw new ORPCError("CONFLITO", {
                    ...errosBase.CONFLITO,
                    cause: erro,
                  });
                }
                throw new ORPCError("ENTRADA_INVALIDA", {
                  ...errosBase.ENTRADA_INVALIDA,
                  cause: erro,
                });
              case 401:
                throw new ORPCError("NAO_AUTENTICADO", {
                  ...errosBase.NAO_AUTENTICADO,
                  cause: erro,
                });
              case 403:
                throw new ORPCError("SEM_PERMISSAO", {
                  ...errosBase.SEM_PERMISSAO,
                  cause: erro,
                });
              case 404:
                throw new ORPCError("NAO_ENCONTRADO", {
                  ...errosBase.NAO_ENCONTRADO,
                  cause: erro,
                });
              case 409:
              case 422:
                throw new ORPCError("CONFLITO", { status: 409, cause: erro });
            }
          }
          throw new ORPCError("INTERNAL_SERVER_ERROR", { cause: erro });
        }),
    }),
  );

type SessaoResolvida = Awaited<
  ReturnType<ReturnType<typeof criarBordaIdentidade>["sessao"]>
>;
type Operacoes = ReturnType<typeof criarOperacoesIdentidade>;

export const criarBordaIdentidade = (
  operacoes: Operacoes,
  cabecalhos: Headers,
  cookies: string[],
) => {
  let sessaoPendente:
    | ReturnType<
        typeof executarIdentidade<
          Effect.Success<ReturnType<Operacoes["sessaoAtual"]>>
        >
      >
    | undefined;
  const sessao = () => {
    sessaoPendente ??= executarIdentidade(operacoes.sessaoAtual());
    return sessaoPendente;
  };
  const resolver: ResolvedorContextos = {
    autenticado: async () => {
      const atual = await sessao();
      return atual === null ? null : atual.contexto;
    },
    chaveApi: () => {
      const chave = cabecalhos.get("x-api-key");
      return chave === null
        ? null
        : executarIdentidade(operacoes.verificarChave(chave));
    },
  };
  return { sessao, resolver, operacoes, cookies };
};

export type ResolverExclusaoTitular = (
  contexto: ContextoAutenticado,
  pedidoId: PedidoTitularId,
) => Promise<
  | { readonly estado: "autorizado"; readonly usuarioId: UsuarioId }
  | { readonly estado: "ja_confirmado" }
  | { readonly estado: "invalido" }
>;

export const rotasIdentidade = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  publicador: PublicadorEventos,
  resolverExclusao: ResolverExclusaoTitular,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
) => {
  const { sessao, operacoes, resolver, cookies } = borda;
  const { publica, autenticada, comChaveApi } = criarDefinidores(resolver);
  const procedimento = contrato.identidade;
  const exigirSessao = async (): Promise<NonNullable<SessaoResolvida>> => {
    const atual = await sessao();
    if (atual === null) {
      throw new ORPCError("NAO_AUTENTICADO", { status: 401 });
    }
    return atual;
  };
  const papelAdmin = (contexto: ContextoAutenticado, recurso: string) =>
    autorizar(contexto, recurso, contexto.papeis.includes("admin"));
  return {
    cadastrarAluno: autenticada(procedimento.cadastrarAluno).handler(
      async ({ context, input }) => {
        await papelAdmin(context, "identidade.cadastrarAluno");
        const cadastro = await executarIdentidade(
          operacoes.cadastrarAluno(context, input),
        );
        await Effect.runPromise(
          publicarEventosPosCommit(publicador, [cadastro.evento]),
        );
        return { usuarioId: cadastro.usuarioId };
      },
    ),
    removerTitular: autenticada(procedimento.removerTitular).handler(
      async ({ context, input }) => {
        await autorizar(
          context,
          "identidade.removerTitular",
          context.papeis.includes("plataforma"),
        );
        const decisao = await resolverExclusao(context, input.pedidoId);
        if (decisao.estado === "ja_confirmado") return null;
        if (decisao.estado === "invalido") {
          await autorizar(
            context,
            "identidade.removerTitular.pedidoInvalido",
            false,
          );
          throw new ORPCError("SEM_PERMISSAO", errosBase.SEM_PERMISSAO);
        }
        const eventos = await executarIdentidade(
          operacoes.removerTitular(context, decisao.usuarioId),
        );
        await Effect.runPromise(publicarEventosPosCommit(publicador, eventos));
        return null;
      },
    ),
    entrar: publica(procedimento.entrar).handler(async ({ input }) => {
      const login = await executarIdentidade(
        operacoes.entrar({ email: input.email, password: input.senha }),
      );
      cookies.push(...login.cookies);
      return login.sessao;
    }),
    sair: autenticada(procedimento.sair).handler(async () => {
      cookies.push(...(await executarIdentidade(operacoes.sair())));
      return null;
    }),
    sessaoAtual: autenticada(procedimento.sessaoAtual).handler(
      ({ context }) => context,
    ),
    trocarSenha: autenticada(procedimento.trocarSenha).handler(
      async ({ input }) => {
        cookies.push(
          ...(await executarIdentidade(
            operacoes.trocarSenha({
              currentPassword: input.senhaAtual,
              newPassword: input.novaSenha,
            }),
          )),
        );
        return null;
      },
    ),
    modoAlunoAtual: autenticada(procedimento.modoAlunoAtual).handler(
      async () => ({ ativo: (await exigirSessao()).verComoAluno }),
    ),
    verComoAluno: autenticada(procedimento.verComoAluno).handler(
      async ({ context, input }) => {
        const atual = await exigirSessao();
        await autorizar(
          context,
          "identidade.verComoAluno",
          atual.podeVerComoAluno,
        );
        await executarIdentidade(
          operacoes.marcarModoAluno(atual.sessaoId, input.ativo),
        );
        return input;
      },
    ),
    criarChaveApi: autenticada(procedimento.criarChaveApi).handler(
      async ({ context, input }) => {
        await papelAdmin(context, "identidade.criarChaveApi");
        return executarIdentidade(operacoes.criarChave(context, input));
      },
    ),
    listarChavesApi: autenticada(procedimento.listarChavesApi).handler(
      async ({ context }) => {
        await papelAdmin(context, "identidade.listarChavesApi");
        return executarIdentidade(operacoes.listarChaves(context));
      },
    ),
    revogarChaveApi: autenticada(procedimento.revogarChaveApi).handler(
      async ({ context, input }) => {
        await papelAdmin(context, "identidade.revogarChaveApi");
        await executarIdentidade(operacoes.revogarChave(context, input.id));
        return null;
      },
    ),
    chaveApiAtual: comChaveApi(procedimento.chaveApiAtual).handler(
      ({ context }) => context,
    ),
  };
};
