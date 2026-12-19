import { contrato, type ContextoAutenticado } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { APIError } from "better-auth";
import { Effect } from "effect";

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
                throw new ORPCError("ENTRADA_INVALIDA", {
                  status: 400,
                  cause: erro,
                });
              case 401:
                throw new ORPCError("NAO_AUTENTICADO", {
                  status: 401,
                  cause: erro,
                });
              case 403:
                throw new ORPCError("SEM_PERMISSAO", {
                  status: 403,
                  cause: erro,
                });
              case 404:
                throw new ORPCError("NAO_ENCONTRADO", {
                  status: 404,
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

export const rotasIdentidade = (
  borda: ReturnType<typeof criarBordaIdentidade>,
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
