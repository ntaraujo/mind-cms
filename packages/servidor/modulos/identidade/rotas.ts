import {
  contrato,
  errosBase,
  type ContextoAutenticado,
  type ResolverExclusaoTitular,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { APIError } from "better-auth";
import { DrizzleQueryError } from "drizzle-orm";
import { Effect } from "effect";
import { DatabaseError } from "pg";

import type { CargosAdministrativosCliente } from "@mind/contrato";
import {
  publicarEventosPosCommit,
  type PublicadorEventos,
  type ReceptorDesfecho,
} from "../../src/eventos/publicador";

import {
  criarDefinidores,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import {
  type criarOperacoesIdentidade,
  type criarRedefinicaoSenha,
  type ErroIdentidade,
} from "./auth";

export const executarIdentidade = <A>(
  efeito: Effect.Effect<A, ErroIdentidade>,
) =>
  Effect.runPromise(
    Effect.matchEffect(efeito, {
      onSuccess: (valor) => Effect.succeed(valor),
      onFailure: (erro) =>
        Effect.sync(() => {
          const { causa } = erro;
          if (
            causa instanceof DrizzleQueryError &&
            causa.cause instanceof DatabaseError &&
            causa.cause.code === "23505" &&
            causa.cause.constraint === "identidade_usuario_email_key"
          ) {
            throw new ORPCError("CONFLITO", {
              ...errosBase.CONFLITO,
              cause: erro,
            });
          }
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

export const rotasRedefinicaoSenha = (
  operacoes: ReturnType<typeof criarRedefinicaoSenha>,
  resolver: ResolvedorContextos,
) => {
  const { publica } = criarDefinidores(resolver);
  return {
    pedirRedefinicaoSenha: publica(
      contrato.identidade.pedirRedefinicaoSenha,
    ).handler(async ({ input, errors }) => {
      await executarIdentidade(
        operacoes.pedirRedefinicaoSenha(input.email).pipe(
          Effect.catchTag("EntregaRedefinicaoIndisponivel", () =>
            Effect.sync(() => {
              throw errors.ENTREGA_INDISPONIVEL();
            }),
          ),
        ),
      );
      return null;
    }),
    redefinirSenha: publica(contrato.identidade.redefinirSenha).handler(
      ({ input }) => executarIdentidade(operacoes.redefinirSenha(input)),
    ),
  };
};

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
    servico: () => null,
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
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
  resolverExclusao: ResolverExclusaoTitular,
  autorizar: (
    contexto: ContextoAutenticado,
    recurso: string,
    permitido: boolean,
  ) => Promise<void>,
  cargosAdministrativos: CargosAdministrativosCliente,
) => {
  const { sessao, operacoes, resolver, cookies } = borda;
  const { publica, autenticada } = criarDefinidores(resolver);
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
    nomeParaSelo: autenticada(procedimento.nomeParaSelo).handler(
      async ({ context }) => {
        await autorizar(
          context,
          "identidade.nomeParaSelo",
          context.papeis.includes("aluno"),
        );
        return (await exigirSessao()).perfil.nome;
      },
    ),
    alunoPertenceAMinhaEmpresa: autenticada(
      procedimento.alunoPertenceAMinhaEmpresa,
    ).handler(async ({ context, input }) => {
      await papelAdmin(context, "identidade.alunoPertenceAMinhaEmpresa");
      return executarIdentidade(
        operacoes.alunoPertenceAMinhaEmpresa(context, input.usuarioId),
      );
    }),
    membrosDaEmpresa: autenticada(procedimento.membrosDaEmpresa).handler(
      async ({ context }) => {
        await papelAdmin(context, "identidade.membrosDaEmpresa");
        const listagem = await executarIdentidade(
          operacoes.listarMembros(context),
        );
        const publicacoes = await Effect.runPromise(
          publicarEventosPosCommit(publicador, [listagem.fato]),
        );
        for (const publicacao of publicacoes) receber(publicacao);
        const cargos = await cargosAdministrativos({
          usuarios: listagem.membros.map((membro) => membro.usuarioId),
        });
        const cargosPorUsuario = new Map(
          cargos.map(({ usuarioId, cargo }) => [usuarioId, cargo]),
        );
        return listagem.membros.map((membro) => {
          const cargo = cargosPorUsuario.get(membro.usuarioId);
          return { ...membro, cargo: cargo === undefined ? null : cargo };
        });
      },
    ),
    chavesApi: {
      listar: autenticada(procedimento.chavesApi.listar).handler(
        async ({ context }) => {
          await papelAdmin(context, "identidade.chavesApi.listar");
          return executarIdentidade(operacoes.listarChaves(context));
        },
      ),
      criar: autenticada(procedimento.chavesApi.criar).handler(
        async ({ context, input }) => {
          await papelAdmin(context, "identidade.chavesApi.criar");
          return executarIdentidade(operacoes.criarChave(context, input));
        },
      ),
      revogar: autenticada(procedimento.chavesApi.revogar).handler(
        async ({ context, input }) => {
          await papelAdmin(context, "identidade.chavesApi.revogar");
          await executarIdentidade(operacoes.revogarChave(context, input.id));
          return null;
        },
      ),
    },
    cadastrarAluno: autenticada(procedimento.cadastrarAluno).handler(
      async ({ context, input }) => {
        await papelAdmin(context, "identidade.cadastrarAluno");
        const cadastro = await executarIdentidade(
          operacoes.cadastrarAluno(context, input),
        );
        const publicacoes = await Effect.runPromise(
          publicarEventosPosCommit(publicador, [cadastro.fato]),
        );
        for (const publicacao of publicacoes) receber(publicacao);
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
        const publicacoes = await Effect.runPromise(
          publicarEventosPosCommit(publicador, eventos),
        );
        for (const publicacao of publicacoes) receber(publicacao);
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
      // Só a sessão: o contexto da chamada traz campos que não são dela.
      ({ context: { usuarioId, empresaId, papeis } }) => ({
        usuarioId,
        empresaId,
        papeis,
      }),
    ),
    perfil: autenticada(procedimento.perfil).handler(
      async () => (await exigirSessao()).perfil,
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
  };
};
