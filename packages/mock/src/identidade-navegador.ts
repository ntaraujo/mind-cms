import {
  contrato,
  marcaAuditoria,
  usuarioIdSchema,
  type ContextoAutenticado,
  type ResolverExclusaoTitular,
  type UsuarioId,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import {
  criarDefinidores,
  criarDefinidoresInternos,
  type ResolvedorContextos,
} from "./contexto";
import { criarRotasRedefinicaoSenhaMock } from "./identidade-redefinicao-senha";
import { criarRotaVinculoMock } from "./identidade-vinculo";
import type { UsuarioMock, VinculoMock } from "./dados/contas";
import type { SaidaEventos } from "./saida";

/** Não há para onde gravar o cookie (fora de uma requisição HTTP). */
export class CookieIndisponivelMock extends Data.TaggedError(
  "CookieIndisponivelMock",
)<{}> {}

export interface CookieSessao {
  ler(): string | null;
  gravar(token: string | null): Effect.Effect<void, CookieIndisponivelMock>;
}

/** O resumo SHA-256 da credencial fictícia falhou no Web Crypto. */
export class FalhaResumoSenhaMock extends Data.TaggedError(
  "FalhaResumoSenhaMock",
)<{
  readonly cause: unknown;
}> {}

/** Mesma representação das credenciais fictícias do app do aluno. */
const resumoDaSenha = (email: string, senha: string) =>
  Effect.tryPromise({
    try: () =>
      crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`${email}:${senha}`),
      ),
    catch: (cause) => new FalhaResumoSenhaMock({ cause }),
  }).pipe(
    Effect.map((resumo) =>
      Array.from(new Uint8Array(resumo), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join(""),
    ),
  );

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
    readonly resultado: Effect.Success<
      ReturnType<SaidaEventos["confirmarExclusao"]>
    >;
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
      criarDefinidoresInternos({ ...resolver, servico: autenticar }),
      alunoAtivo,
      criarClienteAuditoria,
      autenticar,
    );
  const revogarSessoes = (usuarioId: UsuarioId, preservar: string | null) =>
    Effect.gen(function* () {
      const atual = cookie.ler();
      for (const [token, sessao] of sessoes()) {
        if (sessao.usuarioId === usuarioId && token !== preservar) {
          sessoes().delete(token);
          if (token === atual) yield* cookie.gravar(null);
        }
      }
    });
  const auditar = (
    contexto: ContextoAutenticado,
    recurso: string,
    acao: "acesso_negado" | "leitura_sensivel",
  ) => {
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao,
        recurso,
      },
    });
  };
  const negar = (contexto: ContextoAutenticado, recurso: string) =>
    auditar(contexto, recurso, "acesso_negado");
  const admin = (contexto: ContextoAutenticado, recurso: string) => {
    if (contexto.papeis.includes("admin")) return true;
    negar(contexto, recurso);
    return false;
  };
  const criarRotas = (
    resolverExclusao: ResolverExclusaoTitular,
    criarClienteAuditoria: Parameters<typeof criarRotaVinculoMock>[2],
    autorizarConfirmacaoExclusao: ReturnType<
      typeof import("./privacidade").criarMockPrivacidade
    >["autorizarConfirmacaoExclusao"],
    prepararConfirmacaoExclusao: ReturnType<
      typeof import("./privacidade").criarMockPrivacidade
    >["prepararConfirmacaoExclusao"],
  ) => {
    const definidores = criarDefinidores(resolver, saida);
    const { publica, autenticada } = definidores;
    const rotas = contrato.identidade;
    return {
      vinculoPorFato: criarRotaVinculoMock(
        definidores,
        alunoAtivo,
        criarClienteAuditoria,
        resolver.servico,
      ),
      nomeParaSelo: autenticada(rotas.nomeParaSelo).handler(
        ({ context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (!context.papeis.includes("aluno")) {
                negar(context, rotas.nomeParaSelo[marcaAuditoria].recurso);
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              auditar(
                context,
                rotas.nomeParaSelo[marcaAuditoria].recurso,
                "leitura_sensivel",
              );
              const conta = contas().get(context.usuarioId);
              if (conta === undefined)
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              return conta.nome;
            }),
          ),
      ),
      alunoPertenceAMinhaEmpresa: autenticada(
        rotas.alunoPertenceAMinhaEmpresa,
      ).handler(({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (
              !admin(
                context,
                rotas.alunoPertenceAMinhaEmpresa[marcaAuditoria].recurso,
              )
            )
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            auditar(
              context,
              rotas.alunoPertenceAMinhaEmpresa[marcaAuditoria].recurso,
              "leitura_sensivel",
            );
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
        ),
      ),
      entrar: publica(rotas.entrar).handler(({ input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const email = input.email.trim().toLowerCase();
            const hash = yield* resumoDaSenha(email, input.senha);
            const conta = porEmail(email);
            if (conta?.senhaHash !== hash) {
              return yield* Effect.fail(
                errors.NAO_AUTENTICADO({
                  message: "E-mail ou senha incorretos",
                }),
              );
            }
            const anterior = cookie.ler();
            if (anterior !== null) sessoes().delete(anterior);
            const token = crypto.randomUUID();
            sessoes().set(token, { usuarioId: conta.id, modoAluno: false });
            yield* cookie.gravar(token);
            return sessaoDaConta(conta);
          }),
        ),
      ),
      sair: autenticada(rotas.sair).handler(() =>
        Effect.runPromise(
          Effect.gen(function* () {
            const token = cookie.ler();
            if (token !== null) sessoes().delete(token);
            yield* cookie.gravar(null);
            return null;
          }),
        ),
      ),
      sessaoAtual: autenticada(rotas.sessaoAtual).handler(
        // Só a sessão: o contexto da chamada traz campos que não são dela.
        ({ context: { usuarioId, empresaId, papeis } }) => ({
          usuarioId,
          empresaId,
          papeis,
        }),
      ),
      perfil: autenticada(rotas.perfil).handler(({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const conta = contas().get(context.usuarioId);
            if (conta === undefined)
              return yield* Effect.fail(errors.NAO_AUTENTICADO());
            return { nome: conta.nome, email: conta.email };
          }),
        ),
      ),
      ...criarRotasRedefinicaoSenhaMock(definidores),
      cadastrarAluno: autenticada(rotas.cadastrarAluno).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (!admin(context, "identidade.cadastrarAluno"))
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              const token = cookie.ler();
              const email = input.email.trim().toLowerCase();
              const senhaHash = yield* resumoDaSenha(email, input.senha);
              const atual = resolver.autenticado();
              if (
                cookie.ler() !== token ||
                atual?.usuarioId !== context.usuarioId
              ) {
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              }
              if (!admin(atual, "identidade.cadastrarAluno")) {
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              if (porEmail(email) !== undefined)
                return yield* Effect.fail(errors.CONFLITO());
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
            }),
          ),
      ),
      removerTitular: autenticada(rotas.removerTitular).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (!context.papeis.includes("plataforma")) {
                negar(context, "identidade.removerTitular");
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              const token = cookie.ler();
              const decisao = yield* resolverExclusao(context, input.pedidoId);
              if (decisao.estado === "ja_confirmado") return null;
              if (decisao.estado === "invalido") {
                negar(context, "identidade.removerTitular.pedidoInvalido");
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              yield* Effect.scoped(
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
                  const conta = anterior.identidade.contas.get(
                    decisao.usuarioId,
                  );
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
                      vinculosDaPessoa(conta).map(
                        (vinculo) => vinculo.empresaId,
                      ),
                    ),
                  ].map((empresa) => ({ empresa, agora }));
                  const autorizada = autorizarConfirmacaoExclusao(
                    atual,
                    input.pedidoId,
                    capacidade,
                  );
                  if (autorizada === null) {
                    negar(context, "identidade.removerTitular");
                    return yield* Effect.fail(errors.SEM_PERMISSAO());
                  }
                  const preparo = prepararConfirmacaoExclusao(
                    autorizada,
                    agora,
                  );
                  const valor = {
                    identidade: { contas: contasNovas, sessoes: sessoesNovas },
                    privacidade: preparo.projecao,
                  };
                  const resultado = yield* saida.confirmarExclusao(
                    celula,
                    capacidade,
                    anterior,
                    valor,
                    empresas,
                    preparo.fato,
                  );
                  type DesfechoCookie =
                    (typeof resultadosExclusao)[number]["cookie"];
                  const inalterado: DesfechoCookie = { estado: "inalterado" };
                  const limpo: DesfechoCookie = { estado: "limpo" };
                  const desfechoCookie: DesfechoCookie =
                    limparCookie && cookie.ler() === token
                      ? yield* cookie.gravar(null).pipe(
                          Effect.as(limpo),
                          // A falha do cookie é registrada no desfecho, com a causa.
                          Effect.catch((causa) =>
                            Effect.succeed<DesfechoCookie>({
                              estado: "falhou",
                              causa,
                            }),
                          ),
                        )
                      : inalterado;
                  resultadosExclusao.push({
                    resultado,
                    cookie: desfechoCookie,
                  });
                  if (resultado.despacho.estado === "falhou")
                    reportar("despacho");
                  if (desfechoCookie.estado === "falhou") reportar("cookie");
                }),
              );
              return null;
            }),
          ),
      ),
      trocarSenha: autenticada(rotas.trocarSenha).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const conta = contas().get(context.usuarioId);
              if (conta === undefined)
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              const token = cookie.ler();
              const atual = yield* resumoDaSenha(conta.email, input.senhaAtual);
              const senhaHash = yield* resumoDaSenha(
                conta.email,
                input.novaSenha,
              );
              if (
                contas().get(conta.id) !== conta ||
                sessaoAtual()?.usuarioId !== conta.id ||
                cookie.ler() !== token
              )
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              if (conta.senhaHash !== atual)
                return yield* Effect.fail(errors.ENTRADA_INVALIDA());
              contas().set(conta.id, { ...conta, senhaHash });
              yield* revogarSessoes(conta.id, token);
              return null;
            }),
          ),
      ),
      modoAlunoAtual: autenticada(rotas.modoAlunoAtual).handler(({ errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const sessao = sessaoAtual();
            if (sessao === undefined)
              return yield* Effect.fail(errors.NAO_AUTENTICADO());
            return { ativo: sessao.modoAluno };
          }),
        ),
      ),
      verComoAluno: autenticada(rotas.verComoAluno).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              const sessao = sessaoAtual();
              const conta = contas().get(context.usuarioId);
              if (sessao === undefined || conta === undefined)
                return yield* Effect.fail(errors.NAO_AUTENTICADO());
              if (
                !conta.papeis.includes("admin") &&
                !conta.papeis.includes("plataforma")
              ) {
                negar(context, "identidade.verComoAluno");
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              }
              sessao.modoAluno = input.ativo;
              return { ativo: sessao.modoAluno };
            }),
          ),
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
