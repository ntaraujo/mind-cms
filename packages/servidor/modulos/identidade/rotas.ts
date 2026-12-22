import {
  marcaAuditoria,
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
  type criarDefinidores,
  criarDefinidoresInternos,
  type AutorizarAcesso,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import {
  type criarOperacoesIdentidade,
  type criarRedefinicaoSenha,
  type ErroIdentidade,
  UsuarioSemEmpresa,
} from "./auth";

const erroDoContrato = (erro: ErroIdentidade) => {
  const { causa } = erro;
  if (
    causa instanceof DrizzleQueryError &&
    causa.cause instanceof DatabaseError &&
    causa.cause.code === "23505" &&
    causa.cause.constraint === "identidade_usuario_email_key"
  ) {
    return new ORPCError("CONFLITO", { ...errosBase.CONFLITO, cause: erro });
  }
  if (causa instanceof UsuarioSemEmpresa) {
    return new ORPCError("SEM_PERMISSAO", {
      ...errosBase.SEM_PERMISSAO,
      cause: erro,
    });
  }
  if (causa instanceof APIError) {
    switch (causa.statusCode) {
      case 400:
        return causa.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
          ? new ORPCError("CONFLITO", { ...errosBase.CONFLITO, cause: erro })
          : new ORPCError("ENTRADA_INVALIDA", {
              ...errosBase.ENTRADA_INVALIDA,
              cause: erro,
            });
      case 401:
        return new ORPCError("NAO_AUTENTICADO", {
          ...errosBase.NAO_AUTENTICADO,
          cause: erro,
        });
      case 403:
        return new ORPCError("SEM_PERMISSAO", {
          ...errosBase.SEM_PERMISSAO,
          cause: erro,
        });
      case 404:
        return new ORPCError("NAO_ENCONTRADO", {
          ...errosBase.NAO_ENCONTRADO,
          cause: erro,
        });
      case 409:
      case 422:
        return new ORPCError("CONFLITO", { status: 409, cause: erro });
    }
  }
  return new ORPCError("INTERNAL_SERVER_ERROR", { cause: erro });
};

/**
 * Leva um efeito de Identidade ao erro do contrato: a falha de Identidade
 * vira o erro do contrato com a causa original; um erro do contrato já
 * decidido dentro do efeito passa como está.
 */
export const noContrato = <
  A,
  E extends ErroIdentidade | ORPCError<string, unknown>,
>(
  efeito: Effect.Effect<A, E>,
) =>
  Effect.mapError(efeito, (erro) =>
    erro instanceof ORPCError ? erro : erroDoContrato(erro),
  );

/** Executa um efeito de Identidade na borda do handler oRPC. */
export const executarIdentidade = <
  A,
  E extends ErroIdentidade | ORPCError<string, unknown>,
>(
  efeito: Effect.Effect<A, E>,
) => Effect.runPromise(noContrato(efeito));

type Operacoes = ReturnType<typeof criarOperacoesIdentidade>;

export const rotasRedefinicaoSenha = (
  operacoes: ReturnType<typeof criarRedefinicaoSenha>,
  resolver: ResolvedorContextos,
) => {
  const { publica } = criarDefinidoresInternos(resolver);
  return {
    pedirRedefinicaoSenha: publica(
      contrato.identidade.pedirRedefinicaoSenha,
    ).handler(({ input, errors }) =>
      executarIdentidade(
        operacoes.pedirRedefinicaoSenha(input.email).pipe(
          Effect.catchTag("EntregaRedefinicaoIndisponivel", (causa) =>
            Effect.fail(errors.ENTREGA_INDISPONIVEL({ cause: causa })),
          ),
          Effect.as(null),
        ),
      ),
    ),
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
  // A sessão é lida uma vez por requisição; as leituras seguintes reusam o
  // mesmo resultado, inclusive a falha.
  const sessao = Effect.runSync(
    Effect.cached(noContrato(operacoes.sessaoAtual())),
  );
  const resolver: ResolvedorContextos = {
    servico: () => null,
    autenticado: () =>
      sessao.pipe(
        Effect.map((atual) => (atual === null ? null : atual.contexto)),
      ),
    chaveApi: () => {
      const chave = cabecalhos.get("x-api-key");
      return chave === null
        ? Effect.succeed(null)
        : noContrato(operacoes.verificarChave(chave));
    },
  };
  return { sessao, resolver, operacoes, cookies };
};

export const rotasIdentidade = (
  borda: ReturnType<typeof criarBordaIdentidade>,
  { publica, autenticada }: ReturnType<typeof criarDefinidores>,
  publicador: PublicadorEventos,
  receber: ReceptorDesfecho,
  resolverExclusao: ResolverExclusaoTitular,
  autorizar: AutorizarAcesso,
  cargosAdministrativos: CargosAdministrativosCliente,
) => {
  const { sessao, operacoes, cookies } = borda;
  const procedimento = contrato.identidade;
  const exigirSessao = sessao.pipe(
    Effect.flatMap((atual) =>
      atual === null
        ? Effect.fail(
            new ORPCError("NAO_AUTENTICADO", errosBase.NAO_AUTENTICADO),
          )
        : Effect.succeed(atual),
    ),
  );
  const papelAdmin = (
    contexto: ContextoAutenticado,
    recurso: Parameters<AutorizarAcesso>[1],
  ) => autorizar(contexto, recurso, contexto.papeis.includes("admin"));
  const publicar = ({
    fatos,
    despertarEm,
  }: Effect.Success<ReturnType<typeof operacoes.removerTitular>>) =>
    publicarEventosPosCommit(publicador, fatos, despertarEm).pipe(
      Effect.map((publicacoes) => {
        for (const publicacao of publicacoes) receber(publicacao);
      }),
    );
  return {
    nomeParaSelo: autenticada(procedimento.nomeParaSelo).handler(
      ({ context }) =>
        Effect.runPromise(
          autorizar(
            context,
            procedimento.nomeParaSelo[marcaAuditoria],
            context.papeis.includes("aluno"),
          ).pipe(
            Effect.andThen(exigirSessao),
            Effect.map((atual) => atual.perfil.nome),
          ),
        ),
    ),
    alunoPertenceAMinhaEmpresa: autenticada(
      procedimento.alunoPertenceAMinhaEmpresa,
    ).handler(({ context, input }) =>
      Effect.runPromise(
        papelAdmin(
          context,
          procedimento.alunoPertenceAMinhaEmpresa[marcaAuditoria],
        ).pipe(
          Effect.andThen(
            noContrato(
              operacoes.alunoPertenceAMinhaEmpresa(context, input.usuarioId),
            ),
          ),
        ),
      ),
    ),
    membrosDaEmpresa: autenticada(procedimento.membrosDaEmpresa).handler(
      ({ context, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            yield* papelAdmin(
              context,
              contrato.identidade.membrosDaEmpresa[marcaAuditoria],
            );
            const listagem = yield* noContrato(
              operacoes.listarMembros(context),
            );
            yield* publicar(listagem.publicacao);
            const cargos = yield* Effect.tryPromise({
              try: (sinal) =>
                cargosAdministrativos(
                  {
                    usuarios: listagem.membros.map(
                      (membro) => membro.usuarioId,
                    ),
                  },
                  { signal: sinal },
                ),
              catch: (causa) => causa,
            });
            const cargosPorUsuario = new Map(
              cargos.map(({ usuarioId, cargo }) => [usuarioId, cargo]),
            );
            return listagem.membros.map((membro) => {
              const cargo = cargosPorUsuario.get(membro.usuarioId);
              return {
                usuarioId: membro.usuarioId,
                nome: membro.nome,
                email: membro.email,
                papeis: membro.papeis,
                cargo: cargo === undefined ? null : cargo,
              };
            });
          }),
          { signal },
        ),
    ),
    chavesApi: {
      listar: autenticada(procedimento.chavesApi.listar).handler(
        ({ context }) =>
          Effect.runPromise(
            papelAdmin(
              context,
              procedimento.chavesApi.listar[marcaAuditoria],
            ).pipe(Effect.andThen(noContrato(operacoes.listarChaves(context)))),
          ),
      ),
      criar: autenticada(procedimento.chavesApi.criar).handler(
        ({ context, input }) =>
          Effect.runPromise(
            papelAdmin(
              context,
              contrato.identidade.chavesApi.criar[marcaAuditoria],
            ).pipe(
              Effect.andThen(noContrato(operacoes.criarChave(context, input))),
            ),
          ),
      ),
      revogar: autenticada(procedimento.chavesApi.revogar).handler(
        ({ context, input }) =>
          Effect.runPromise(
            papelAdmin(
              context,
              contrato.identidade.chavesApi.revogar[marcaAuditoria],
            ).pipe(
              Effect.andThen(
                noContrato(operacoes.revogarChave(context, input.id)),
              ),
              Effect.as(null),
            ),
          ),
      ),
    },
    cadastrarAluno: autenticada(procedimento.cadastrarAluno).handler(
      ({ context, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            yield* papelAdmin(
              context,
              contrato.identidade.cadastrarAluno[marcaAuditoria],
            );
            const cadastro = yield* noContrato(
              operacoes.cadastrarAluno(context, input),
            );
            yield* publicar(cadastro.publicacao);
            return { usuarioId: cadastro.usuarioId };
          }),
        ),
    ),
    removerTitular: autenticada(procedimento.removerTitular).handler(
      ({ context, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            yield* autorizar(
              context,
              contrato.identidade.removerTitular[marcaAuditoria],
              context.papeis.includes("plataforma"),
            );
            const decisao = yield* resolverExclusao(context, input.pedidoId);
            if (decisao.estado === "ja_confirmado") return null;
            if (decisao.estado === "invalido") {
              return yield* autorizar(
                context,
                {
                  ...procedimento.removerTitular[marcaAuditoria],
                  recurso: "identidade.removerTitular.pedidoInvalido",
                },
                false,
              ).pipe(Effect.as(null));
            }
            const eventos = yield* noContrato(
              operacoes.removerTitular(context, decisao.usuarioId),
            );
            yield* publicar(eventos);
            return null;
          }),
        ),
    ),
    entrar: publica(procedimento.entrar).handler(({ input }) =>
      Effect.runPromise(
        noContrato(
          operacoes.entrar({ email: input.email, password: input.senha }),
        ).pipe(
          Effect.map((login) => {
            cookies.push(...login.cookies);
            return login.sessao;
          }),
        ),
      ),
    ),
    sair: autenticada(procedimento.sair).handler(() =>
      Effect.runPromise(
        noContrato(operacoes.sair()).pipe(
          Effect.map((novos) => {
            cookies.push(...novos);
            return null;
          }),
        ),
      ),
    ),
    sessaoAtual: autenticada(procedimento.sessaoAtual).handler(
      // Só a sessão: o contexto da chamada traz campos que não são dela.
      ({ context: { usuarioId, empresaId, papeis } }) => ({
        usuarioId,
        empresaId,
        papeis,
      }),
    ),
    perfil: autenticada(procedimento.perfil).handler(() =>
      Effect.runPromise(exigirSessao.pipe(Effect.map((atual) => atual.perfil))),
    ),
    trocarSenha: autenticada(procedimento.trocarSenha).handler(({ input }) =>
      Effect.runPromise(
        noContrato(
          operacoes.trocarSenha({
            currentPassword: input.senhaAtual,
            newPassword: input.novaSenha,
          }),
        ).pipe(
          Effect.map((novos) => {
            cookies.push(...novos);
            return null;
          }),
        ),
      ),
    ),
    modoAlunoAtual: autenticada(procedimento.modoAlunoAtual).handler(() =>
      Effect.runPromise(
        exigirSessao.pipe(
          Effect.map((atual) => ({ ativo: atual.verComoAluno })),
        ),
      ),
    ),
    verComoAluno: autenticada(procedimento.verComoAluno).handler(
      ({ context, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const atual = yield* exigirSessao;
            yield* autorizar(
              context,
              contrato.identidade.verComoAluno[marcaAuditoria],
              atual.podeVerComoAluno,
            );
            yield* noContrato(
              operacoes.marcarModoAluno(atual.sessaoId, input.ativo),
            );
            return input;
          }),
        ),
    ),
  };
};
