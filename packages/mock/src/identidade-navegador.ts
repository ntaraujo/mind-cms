import {
  contrato,
  usuarioIdSchema,
  type ContextoAutenticado,
  type ResolverExclusaoTitular,
  type UsuarioId,
} from "@mind/contrato";
import { Effect, Result } from "effect";

import { criarDefinidores, type ResolvedorContextos } from "./contexto";
import { criarRotasRedefinicaoSenhaMock } from "./identidade-redefinicao-senha";
import { criarRotaVinculoMock } from "./identidade-vinculo";
import type { UsuarioMock, VinculoMock } from "./dados/contas";
import type { SaidaEventos } from "./saida";

export interface CookieSessao {
  ler(): string | null;
  gravar(token: string | null): void;
}

/** Mesma representação das credenciais fictícias do app do aluno. */
const resumoDaSenha = async (email: string, senha: string): Promise<string> => {
  const bytes = new TextEncoder().encode(`${email}:${senha}`);
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(resumo, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
};

export type PessoaMock = Omit<UsuarioMock, "senhaHash">;

export const pessoaMock = ({ senhaHash: _senhaHash, ...pessoa }: UsuarioMock) =>
  pessoa;

/** Todos os vínculos do titular: o da sessão e os adicionais. */
export const vinculosDaPessoa = (
  pessoa: Pick<UsuarioMock, "empresaId" | "papeis" | "vinculosAdicionais">,
): readonly VinculoMock[] => [
  { empresaId: pessoa.empresaId, papeis: pessoa.papeis },
  ...pessoa.vinculosAdicionais,
];

export const criarProjecaoIdentidadeMock = (
  contasIniciais: readonly UsuarioMock[],
) => ({
  contas: new Map(contasIniciais.map((conta) => [conta.id, conta])),
  sessoes: new Map<
    string,
    { readonly usuarioId: UsuarioId; modoAluno: boolean }
  >(),
});

export type ProjecaoIdentidadeMock = ReturnType<
  typeof criarProjecaoIdentidadeMock
>;

export const criarIdentidadeNavegador = (
  celula: ReturnType<SaidaEventos["criarCelulaExclusao"]>,
  cookie: CookieSessao,
  resolverChaveApi: ResolvedorContextos["chaveApi"],
  saida: SaidaEventos,
  iniciarTitular: ReturnType<
    typeof import("./saida").criarCoordenacaoTitularMock
  >["iniciarTitular"],
  reportarExclusao: (diagnostico: {
    readonly etapa: "cookie" | "despacho";
    readonly desfecho: "falhou";
  }) => undefined,
) => {
  const contas = () => celula.valor.identidade.contas;
  const sessoes = () => celula.valor.identidade.sessoes;
  const resultadosExclusao: {
    readonly resultado: ReturnType<SaidaEventos["confirmarExclusao"]>;
    readonly cookie:
      | { readonly estado: "inalterado" | "limpo" }
      | { readonly estado: "falhou"; readonly causa: ErrorOptions["cause"] };
  }[] = [];
  const falhasRelatoExclusao: {
    readonly etapa: "cookie" | "despacho";
    readonly causa: ErrorOptions["cause"];
  }[] = [];
  const reportar = (etapa: "cookie" | "despacho") =>
    Effect.runSync(
      Effect.try({
        try: () => reportarExclusao({ etapa, desfecho: "falhou" }),
        catch: (causa): ErrorOptions["cause"] => causa,
      }).pipe(
        Effect.catch((causa) =>
          Effect.sync(() => {
            falhasRelatoExclusao.push({ etapa, causa });
          }),
        ),
      ),
    );
  const porEmail = (email: string) =>
    [...contas().values()].find((conta) => conta.email === email);
  const sessaoAtual = () => {
    const token = cookie.ler();
    return token === null ? undefined : sessoes().get(token);
  };
  const sessaoDaConta = (conta: UsuarioMock): ContextoAutenticado => ({
    usuarioId: conta.id,
    empresaId: conta.empresaId,
    papeis: conta.papeis,
  });
  const resolver: ResolvedorContextos = {
    servico: () => null,
    autenticado: () => {
      const sessao = sessaoAtual();
      if (sessao === undefined) return null;
      const conta = contas().get(sessao.usuarioId);
      if (conta === undefined) return null;
      const contexto = sessaoDaConta(conta);
      return sessao.modoAluno ? { ...contexto, papeis: ["aluno"] } : contexto;
    },
    chaveApi: resolverChaveApi,
  };
  const pessoa = (usuarioId: UsuarioId) => {
    const conta = contas().get(usuarioId);
    return conta === undefined ? undefined : pessoaMock(conta);
  };
  const alunoAtivo = (
    empresaId: ContextoAutenticado["empresaId"],
    usuarioId: UsuarioId,
  ) => {
    const conta = contas().get(usuarioId);
    return (
      conta !== undefined &&
      vinculosDaPessoa(conta).some(
        (vinculo) =>
          vinculo.empresaId === empresaId && vinculo.papeis.includes("aluno"),
      )
    );
  };
  const criarRotaVinculoServico = (
    autenticar: ResolvedorContextos["servico"],
    criarClienteAuditoria: Parameters<typeof criarRotaVinculoMock>[2],
  ) =>
    criarRotaVinculoMock(
      criarDefinidores({ ...resolver, servico: autenticar }),
      alunoAtivo,
      criarClienteAuditoria,
    );
  const revogarSessoes = (usuarioId: UsuarioId, preservar: string | null) => {
    const atual = cookie.ler();
    for (const [token, sessao] of sessoes()) {
      if (sessao.usuarioId === usuarioId && token !== preservar) {
        sessoes().delete(token);
        if (token === atual) cookie.gravar(null);
      }
    }
  };
  const negar = (contexto: ContextoAutenticado, recurso: string) => {
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao: "acesso_negado",
        recurso,
      },
    });
  };
  const admin = (contexto: ContextoAutenticado, recurso: string) => {
    if (contexto.papeis.includes("admin")) return true;
    negar(contexto, recurso);
    return false;
  };
  const criarRotas = (
    resolverExclusao: ResolverExclusaoTitular,
    criarClienteAuditoria: Parameters<typeof criarRotaVinculoMock>[2],
    autorizarConfirmacaoExclusao: (
      contexto: ContextoAutenticado,
      pedidoId: Parameters<ResolverExclusaoTitular>[1],
      capacidade: object,
    ) => boolean,
    prepararConfirmacaoExclusao: ReturnType<
      typeof import("./privacidade").criarMockPrivacidade
    >["prepararConfirmacaoExclusao"],
  ) => {
    const definidores = criarDefinidores(resolver);
    const { publica, autenticada } = definidores;
    const rotas = contrato.identidade;
    return {
      vinculoPorFato: criarRotaVinculoMock(
        definidores,
        alunoAtivo,
        criarClienteAuditoria,
      ),
      nomeParaSelo: autenticada(rotas.nomeParaSelo).handler(
        ({ context, errors }) => {
          if (!context.papeis.includes("aluno")) {
            negar(context, "identidade.nomeParaSelo");
            throw errors.SEM_PERMISSAO();
          }
          const conta = contas().get(context.usuarioId);
          if (conta === undefined) throw errors.NAO_AUTENTICADO();
          return conta.nome;
        },
      ),
      alunoPertenceAMinhaEmpresa: autenticada(
        rotas.alunoPertenceAMinhaEmpresa,
      ).handler(({ context, input, errors }) => {
        if (!admin(context, "identidade.alunoPertenceAMinhaEmpresa"))
          throw errors.SEM_PERMISSAO();
        const conta = contas().get(input.usuarioId);
        return (
          conta !== undefined &&
          vinculosDaPessoa(conta).some(
            (vinculo) =>
              vinculo.empresaId === context.empresaId &&
              vinculo.papeis.includes("aluno"),
          )
        );
      }),
      entrar: publica(rotas.entrar).handler(async ({ input, errors }) => {
        const email = input.email.trim().toLowerCase();
        const hash = await resumoDaSenha(email, input.senha);
        const conta = porEmail(email);
        if (conta?.senhaHash !== hash) {
          throw errors.NAO_AUTENTICADO({
            message: "E-mail ou senha incorretos",
          });
        }
        const anterior = cookie.ler();
        if (anterior !== null) sessoes().delete(anterior);
        const token = crypto.randomUUID();
        sessoes().set(token, { usuarioId: conta.id, modoAluno: false });
        cookie.gravar(token);
        return sessaoDaConta(conta);
      }),
      sair: autenticada(rotas.sair).handler(() => {
        const token = cookie.ler();
        if (token !== null) sessoes().delete(token);
        cookie.gravar(null);
        return null;
      }),
      sessaoAtual: autenticada(rotas.sessaoAtual).handler(
        // Só a sessão: o contexto da chamada traz campos que não são dela.
        ({ context: { usuarioId, empresaId, papeis } }) => ({
          usuarioId,
          empresaId,
          papeis,
        }),
      ),
      perfil: autenticada(rotas.perfil).handler(({ context, errors }) => {
        const conta = contas().get(context.usuarioId);
        if (conta === undefined) throw errors.NAO_AUTENTICADO();
        return { nome: conta.nome, email: conta.email };
      }),
      ...criarRotasRedefinicaoSenhaMock(definidores),
      cadastrarAluno: autenticada(rotas.cadastrarAluno).handler(
        async ({ context, input, errors }) => {
          if (!admin(context, "identidade.cadastrarAluno"))
            throw errors.SEM_PERMISSAO();
          const token = cookie.ler();
          const email = input.email.trim().toLowerCase();
          const senhaHash = await resumoDaSenha(email, input.senha);
          const atual = resolver.autenticado();
          if (
            cookie.ler() !== token ||
            atual?.usuarioId !== context.usuarioId
          ) {
            throw errors.NAO_AUTENTICADO();
          }
          if (!admin(atual, "identidade.cadastrarAluno")) {
            throw errors.SEM_PERMISSAO();
          }
          if (porEmail(email) !== undefined) throw errors.CONFLITO();
          const id = usuarioIdSchema.parse(crypto.randomUUID());
          contas().set(id, {
            id,
            email,
            senhaHash,
            empresaId: context.empresaId,
            nome: input.nome,
            papeis: ["aluno"],
            vinculosAdicionais: [],
            perfil: null,
            metaSemanal: null,
          });
          saida.registrar(context.empresaId, new Date(), {
            tipo: "usuario.criado",
            payload: { usuarioId: id },
          });
          return { usuarioId: id };
        },
      ),
      removerTitular: autenticada(rotas.removerTitular).handler(
        async ({ context, input, errors }) => {
          if (!context.papeis.includes("plataforma")) {
            negar(context, "identidade.removerTitular");
            throw errors.SEM_PERMISSAO();
          }
          const token = cookie.ler();
          const decisao = await resolverExclusao(context, input.pedidoId);
          if (decisao.estado === "ja_confirmado") return null;
          if (decisao.estado === "invalido") {
            negar(context, "identidade.removerTitular.pedidoInvalido");
            throw errors.SEM_PERMISSAO();
          }
          await Effect.runPromise(
            Effect.scoped(
              Effect.gen(function* () {
                const capacidade = yield* iniciarTitular(
                  decisao.usuarioId,
                  context.empresaId,
                );
                const atual = resolver.autenticado();
                if (
                  cookie.ler() !== token ||
                  atual === null ||
                  atual.usuarioId !== context.usuarioId ||
                  atual.empresaId !== context.empresaId ||
                  !atual.papeis.includes("plataforma")
                )
                  return yield* Effect.fail(errors.NAO_AUTENTICADO());
                const anterior = celula.valor;
                const conta = anterior.identidade.contas.get(decisao.usuarioId);
                if (conta === undefined)
                  return yield* Effect.fail(errors.NAO_AUTENTICADO());
                const contasNovas = new Map(anterior.identidade.contas);
                const sessoesNovas = new Map(anterior.identidade.sessoes);
                contasNovas.delete(conta.id);
                let limparCookie = false;
                for (const [chave, sessao] of sessoesNovas) {
                  if (sessao.usuarioId === conta.id) {
                    sessoesNovas.delete(chave);
                    if (chave === token) limparCookie = true;
                  }
                }
                const agora = new Date();
                const empresas = [
                  ...new Set(
                    vinculosDaPessoa(conta).map((vinculo) => vinculo.empresaId),
                  ),
                ].map((empresa) => ({ empresa, agora }));
                const preparo = prepararConfirmacaoExclusao(
                  atual,
                  input.pedidoId,
                  capacidade,
                  agora,
                );
                const valor = {
                  identidade: { contas: contasNovas, sessoes: sessoesNovas },
                  privacidade: preparo.projecao,
                };
                if (
                  !autorizarConfirmacaoExclusao(
                    atual,
                    input.pedidoId,
                    capacidade,
                  )
                )
                  return yield* Effect.fail(errors.SEM_PERMISSAO());
                const resultado = saida.confirmarExclusao(
                  celula,
                  capacidade,
                  anterior,
                  valor,
                  empresas,
                  preparo.fato,
                );
                type DesfechoCookie =
                  (typeof resultadosExclusao)[number]["cookie"];
                const desfechoCookie: DesfechoCookie = limparCookie
                  ? yield* Effect.try({
                      try: (): DesfechoCookie => {
                        if (cookie.ler() !== token)
                          return { estado: "inalterado" };
                        cookie.gravar(null);
                        return { estado: "limpo" };
                      },
                      catch: (causa): DesfechoCookie => ({
                        estado: "falhou",
                        causa,
                      }),
                    }).pipe(Effect.result, Effect.map(Result.merge))
                  : { estado: "inalterado" };
                resultadosExclusao.push({ resultado, cookie: desfechoCookie });
                if (resultado.despacho.estado === "falhou")
                  reportar("despacho");
                if (desfechoCookie.estado === "falhou") reportar("cookie");
              }),
            ),
          );
          return null;
        },
      ),
      trocarSenha: autenticada(rotas.trocarSenha).handler(
        async ({ context, input, errors }) => {
          const conta = contas().get(context.usuarioId);
          if (conta === undefined) throw errors.NAO_AUTENTICADO();
          const token = cookie.ler();
          const atual = await resumoDaSenha(conta.email, input.senhaAtual);
          const senhaHash = await resumoDaSenha(conta.email, input.novaSenha);
          if (
            contas().get(conta.id) !== conta ||
            sessaoAtual()?.usuarioId !== conta.id ||
            cookie.ler() !== token
          )
            throw errors.NAO_AUTENTICADO();
          if (conta.senhaHash !== atual) throw errors.ENTRADA_INVALIDA();
          contas().set(conta.id, { ...conta, senhaHash });
          revogarSessoes(conta.id, token);
          return null;
        },
      ),
      modoAlunoAtual: autenticada(rotas.modoAlunoAtual).handler(
        ({ errors }) => {
          const sessao = sessaoAtual();
          if (sessao === undefined) throw errors.NAO_AUTENTICADO();
          return { ativo: sessao.modoAluno };
        },
      ),
      verComoAluno: autenticada(rotas.verComoAluno).handler(
        ({ context, input, errors }) => {
          const sessao = sessaoAtual();
          const conta = contas().get(context.usuarioId);
          if (sessao === undefined || conta === undefined)
            throw errors.NAO_AUTENTICADO();
          if (
            !conta.papeis.includes("admin") &&
            !conta.papeis.includes("plataforma")
          ) {
            negar(context, "identidade.verComoAluno");
            throw errors.SEM_PERMISSAO();
          }
          sessao.modoAluno = input.ativo;
          return input;
        },
      ),
    };
  };
  return {
    resolver,
    criarRotas,
    criarRotaVinculoServico,
    resultadosExclusao: () => resultadosExclusao.slice(),
    falhasRelatoExclusao: () => falhasRelatoExclusao.slice(),
    pessoa,
    alunoAtivo,
    pessoas: () => [...contas().values()].map(pessoaMock),
    alunosDaEmpresa: (empresaId: ContextoAutenticado["empresaId"]) =>
      [...contas().values()]
        .filter((conta) =>
          vinculosDaPessoa(conta).some(
            (vinculo) =>
              vinculo.empresaId === empresaId &&
              vinculo.papeis.includes("aluno"),
          ),
        )
        .map((conta) => conta.id),
  };
};
