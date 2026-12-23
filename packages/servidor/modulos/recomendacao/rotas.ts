import {
  aplicarMascaramento,
  contrato,
  eventoDominioIdSchema,
  marcaAuditoria,
  type ContextoAutenticado,
  type AcaoAuditoria,
  type EventoDominioId,
  type PerfilAluno,
  type ResultadoPerfilInicial,
  type TemaDesafio,
  type UsuarioId,
} from "@mind/contrato";
import { implement, type ORPCErrorConstructorMap } from "@orpc/server";
import { Cause, Effect } from "effect";

import {
  FalhaBloqueioBanco,
  type BancoComContexto,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import {
  recusarComAuditoria,
  exigirSessao,
  type ResolvedorContextos,
} from "../../src/rotas/contexto";
import {
  decidirRecomendacao,
  selecionarTrilhaParaPerfil,
  type CursoRecomendacao,
} from "@mind/contrato";
import {
  lerLembreteTitular,
  projetarOrdemCatalogo,
  projetarRecomendacao,
  type FontesRecomendacao,
} from "./projecao";
import {
  FalhaDependenciaRecomendacao,
  PrazoRecomendacao,
  TitularPerfilRemovido,
} from "./erros";
import {
  bloquearPrioridade,
  gravarPerfil,
  lerPerfil,
  lerRevisaoPerfil,
  lerRevisaoPrioridade,
  lerRegras,
  lerSinais,
  proximaRevisao,
  registrarPrioridade,
} from "./repositorio";

export type { FontesRecomendacao } from "./projecao";

export interface ModeloRecomendacao {
  readonly classificar: (
    textoMascarado: string,
  ) => Effect.Effect<TemaDesafio | null, Error>;
  readonly justificar: (dados: {
    readonly lidera: PerfilAluno["lidera"];
    readonly objetivos: PerfilAluno["objetivos"];
    readonly tema: PerfilAluno["tema"];
    readonly objetivoAplicado: PerfilAluno["objetivos"][number];
    readonly pilar: CursoRecomendacao["pilar"];
  }) => Effect.Effect<string, Error>;
}

export interface DependenciasRecomendacao {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly fontes: FontesRecomendacao;
  readonly modelo: ModeloRecomendacao;
  readonly verificarTitularAtivo: (
    tx: TransacaoComContexto,
  ) => Effect.Effect<boolean, Error>;
  readonly sessaoVigente: () => Effect.Effect<
    ContextoAutenticado | null,
    Error
  >;
  readonly executarPerfil: (
    contexto: ContextoAutenticado,
    operacao: (tx: TransacaoComContexto) => Effect.Effect<
      {
        readonly resultado: ResultadoPerfilInicial;
        readonly saida: EventoDominioId | null;
      },
      Error
    >,
  ) => Effect.Effect<ResultadoPerfilInicial, Error>;
}

/** Os erros que o contrato de Recomendação declara. */
type ErrosRecomendacao = ORPCErrorConstructorMap<
  (typeof contrato.recomendacao.visaoDoAluno)["~orpc"]["errorMap"]
>;

export const criarRotasRecomendacao = (
  resolver: ResolvedorContextos,
  {
    abrirBanco,
    fontes,
    modelo,
    executarPerfil,
    verificarTitularAtivo,
    sessaoVigente,
  }: DependenciasRecomendacao,
) => {
  const rotas = implement(
    contrato.recomendacao satisfies import("@mind/contrato").RotasComAuditoriaPropria,
  ).use(exigirSessao(resolver));
  // A leitura sensível de quem pede entra na transação da decisão.
  const projetar = (
    contexto: ContextoAutenticado,
    aluno: UsuarioId,
    recurso: `recomendacao.${keyof typeof contrato.recomendacao}`,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco;
        return yield* projetarRecomendacao(
          banco,
          fontes,
          contexto,
          aluno,
          (tx) => registrarAcesso(tx, contexto, "leitura_sensivel", recurso),
        );
      }),
    );
  const registrarAcesso = (
    tx: TransacaoComContexto,
    contexto: ContextoAutenticado,
    acao: AcaoAuditoria,
    recurso: `recomendacao.${keyof typeof contrato.recomendacao}`,
  ) =>
    tx.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      tipo: "auditoria.registro_solicitado",
      versao: 1,
      empresa: contexto.empresaId,
      ocorridoEm: new Date().toISOString(),
      payload: { usuarioId: contexto.usuarioId, acao, recurso },
    });
  const auditar = (
    contexto: ContextoAutenticado,
    acao: AcaoAuditoria,
    recurso: `recomendacao.${keyof typeof contrato.recomendacao}`,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco;
        yield* banco.executar(contexto, (tx) =>
          registrarAcesso(tx, contexto, acao, recurso),
        );
      }),
    );
  const alunoAtivo = (contexto: ContextoAutenticado, aluno: UsuarioId) =>
    fontes.alunoAtivo(contexto, aluno).pipe(
      Effect.mapError((causa) =>
        causa instanceof FalhaBloqueioBanco
          ? causa
          : new FalhaDependenciaRecomendacao({ etapa: "vinculo", causa }),
      ),
      Effect.timeout("10 seconds"),
      Effect.catchIf(Cause.isTimeoutError, (causa) =>
        Effect.fail(new PrazoRecomendacao({ etapa: "vinculo", causa })),
      ),
    );
  /** Leva as falhas de Recomendação aos erros do contrato, com a causa. */
  const noContrato = <A, E, R>(
    efeito: Effect.Effect<A, E, R>,
    errors: ErrosRecomendacao,
  ) =>
    efeito.pipe(
      // Prazo da operação inteira: ao vencer, falha por prazo (§2.5).
      Effect.timeout("30 seconds"),
      Effect.catchIf(Cause.isTimeoutError, (causa) =>
        Effect.fail(new PrazoRecomendacao({ etapa: "operacao", causa })),
      ),
      Effect.catchIf(
        (cause) => cause instanceof FalhaBloqueioBanco,
        (cause) =>
          Effect.fail(errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause })),
      ),
      Effect.catchIf(
        (cause) => cause instanceof PrazoRecomendacao,
        (cause) => Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
      ),
      Effect.catchIf(
        (cause) => cause instanceof FalhaDependenciaRecomendacao,
        (cause) => Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
      ),
    );
  /**
   * A leitura de outro aluno: só admin ou plataforma, só aluno ativo da
   * empresa; a negação e a leitura ficam auditadas, uma vez por leitura.
   */
  const projetarOutroAluno = (
    context: ContextoAutenticado,
    aluno: UsuarioId,
    errors: ErrosRecomendacao,
  ) =>
    noContrato(
      Effect.gen(function* () {
        if (
          !context.papeis.includes("admin") &&
          !context.papeis.includes("plataforma")
        ) {
          return yield* recusarComAuditoria(
            errors.SEM_PERMISSAO(),
            auditar(context, "acesso_negado", "recomendacao.visaoDoAluno"),
          );
        }
        if (!(yield* alunoAtivo(context, aluno))) {
          return yield* recusarComAuditoria(
            errors.NAO_ENCONTRADO(),
            auditar(context, "acesso_negado", "recomendacao.visaoDoAluno"),
          );
        }
        return yield* projetar(context, aluno, "recomendacao.visaoDoAluno");
      }),
      errors,
    );
  /** Só a negativa: quem não é aluno é recusado com o registro. */
  const recusarSeNaoAluno = (
    context: ContextoAutenticado,
    recurso: keyof typeof contrato.recomendacao,
    errors: Pick<ErrosRecomendacao, "SEM_PERMISSAO">,
  ) =>
    context.papeis.includes("aluno")
      ? Effect.void
      : recusarComAuditoria(
          errors.SEM_PERMISSAO(),
          auditar(
            context,
            "acesso_negado",
            contrato.recomendacao[recurso][marcaAuditoria].recurso,
          ),
        );
  const exigirAluno = (
    context: ContextoAutenticado,
    recurso: keyof typeof contrato.recomendacao,
    errors: Pick<ErrosRecomendacao, "SEM_PERMISSAO">,
  ) =>
    Effect.gen(function* () {
      const politica = contrato.recomendacao[recurso][marcaAuditoria];
      yield* recusarSeNaoAluno(context, recurso, errors);
      if (
        recurso !== "responderPerfilInicial" &&
        politica.leitura === "dominio"
      )
        yield* auditar(context, "leitura_sensivel", politica.recurso);
    });
  const politicaPerfil =
    contrato.recomendacao.responderPerfilInicial[marcaAuditoria];
  return {
    inicio: rotas.inicio.handler(({ context, errors }) =>
      Effect.runPromise(
        recusarSeNaoAluno(context, "inicio", errors).pipe(
          Effect.andThen(
            noContrato(
              Effect.gen(function* () {
                const projecao = yield* projetar(
                  context,
                  context.usuarioId,
                  "recomendacao.inicio",
                );
                const lembreteReflexao = yield* lerLembreteTitular(
                  fontes,
                  context,
                );
                return { ...projecao.inicio, lembreteReflexao };
              }),
              errors,
            ),
          ),
        ),
      ),
    ),
    ordemCatalogo: rotas.ordemCatalogo.handler(({ context, errors }) =>
      Effect.runPromise(
        recusarSeNaoAluno(context, "ordemCatalogo", errors).pipe(
          Effect.andThen(
            noContrato(
              Effect.scoped(
                Effect.gen(function* () {
                  const banco = yield* abrirBanco;
                  return yield* projetarOrdemCatalogo(
                    banco,
                    fontes,
                    context,
                    context.usuarioId,
                    (tx) =>
                      registrarAcesso(
                        tx,
                        context,
                        "leitura_sensivel",
                        "recomendacao.ordemCatalogo",
                      ),
                  );
                }),
              ),
              errors,
            ),
          ),
        ),
      ),
    ),
    visaoDoAluno: rotas.visaoDoAluno.handler(({ context, input, errors }) =>
      Effect.runPromise(
        projetarOutroAluno(context, input.usuarioId, errors).pipe(
          Effect.map((projecao) => ({
            inicio: projecao.inicio,
            ordem: projecao.ordem,
          })),
        ),
      ),
    ),
    perfilInicial: rotas.perfilInicial.handler(({ context, errors }) =>
      Effect.runPromise(
        // A leitura sensível entra na transação da própria leitura.
        recusarSeNaoAluno(context, "perfilInicial", errors).pipe(
          Effect.andThen(
            Effect.scoped(
              Effect.gen(function* () {
                const banco = yield* abrirBanco;
                return yield* banco.executar(context, (tx) =>
                  registrarAcesso(
                    tx,
                    context,
                    "leitura_sensivel",
                    contrato.recomendacao.perfilInicial[marcaAuditoria].recurso,
                  ).pipe(Effect.andThen(lerPerfil(tx, context))),
                );
              }),
            ).pipe(
              Effect.timeout("30 seconds"),
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
            ),
          ),
          Effect.map((perfil) =>
            perfil === null
              ? { estado: "pendente" as const }
              : { estado: "respondido" as const, perfil },
          ),
        ),
      ),
    ),
    responderPerfilInicial: rotas.responderPerfilInicial.handler(
      ({ context, input, errors, signal }) =>
        Effect.runPromise(
          exigirAluno(context, "responderPerfilInicial", errors).pipe(
            Effect.andThen(
              Effect.scoped(
                Effect.gen(function* () {
                  const auditarRevisao = () =>
                    politicaPerfil.leitura === "dominio"
                      ? auditar(
                          context,
                          "leitura_sensivel",
                          politicaPerfil.recurso,
                        )
                      : Effect.void;
                  const protegerTitular = (tx: TransacaoComContexto) =>
                    verificarTitularAtivo(tx).pipe(
                      Effect.flatMap((ativo) =>
                        ativo ? Effect.void : new TitularPerfilRemovido(),
                      ),
                    );
                  yield* auditarRevisao();
                  const inicial = yield* Effect.scoped(
                    abrirBanco.pipe(
                      Effect.flatMap((banco) =>
                        banco.executar(context, (tx) =>
                          Effect.gen(function* () {
                            yield* protegerTitular(tx);
                            const revisao = yield* lerRevisaoPerfil(
                              tx,
                              context,
                            );
                            const regras = yield* lerRegras(
                              tx,
                              context.empresaId,
                            );
                            const prioridade = yield* lerRevisaoPrioridade(
                              tx,
                              context,
                            );
                            return { revisao, regras, prioridade };
                          }),
                        ),
                      ),
                    ),
                  );
                  const classificacao =
                    input.desafio === null
                      ? null
                      : yield* modelo
                          .classificar(
                            aplicarMascaramento(input.desafio).saida.texto,
                          )
                          .pipe(
                            Effect.mapError(
                              (causa) =>
                                new FalhaDependenciaRecomendacao({
                                  etapa: "classificacao",
                                  causa,
                                }),
                            ),
                            Effect.timeout("10 seconds"),
                            Effect.catchIf(Cause.isTimeoutError, (causa) =>
                              Effect.fail(
                                new PrazoRecomendacao({
                                  etapa: "classificacao",
                                  causa,
                                }),
                              ),
                            ),
                          );
                  const perfil: PerfilAluno = {
                    cargo: input.cargo,
                    lidera: input.lidera,
                    objetivos: input.objetivos,
                    tema: classificacao,
                  };
                  const lerFontes = () =>
                    fontes.ler(context, context.usuarioId).pipe(
                      Effect.mapError((causa) =>
                        causa instanceof FalhaBloqueioBanco
                          ? causa
                          : new FalhaDependenciaRecomendacao({
                              etapa: "fontes",
                              causa,
                            }),
                      ),
                      Effect.timeout("10 seconds"),
                      Effect.catchIf(Cause.isTimeoutError, (causa) =>
                        Effect.fail(
                          new PrazoRecomendacao({ etapa: "fontes", causa }),
                        ),
                      ),
                    );
                  const primeiraFonte = yield* lerFontes();
                  const selecao = selecionarTrilhaParaPerfil(
                    perfil,
                    inicial.regras,
                    primeiraFonte.cursos,
                  );
                  if (selecao === null)
                    return yield* Effect.fail(
                      errors.REGRA_RECOMENDACAO_INDISPONIVEL(),
                    );
                  const texto = yield* modelo
                    .justificar({
                      lidera: perfil.lidera,
                      objetivos: perfil.objetivos,
                      tema: perfil.tema,
                      objetivoAplicado: selecao.objetivoAplicado,
                      pilar: selecao.pilar,
                    })
                    .pipe(
                      Effect.mapError(
                        (causa) =>
                          new FalhaDependenciaRecomendacao({
                            etapa: "justificativa",
                            causa,
                          }),
                      ),
                      Effect.timeout("10 seconds"),
                      Effect.catchIf(Cause.isTimeoutError, (causa) =>
                        Effect.fail(
                          new PrazoRecomendacao({
                            etapa: "justificativa",
                            causa,
                          }),
                        ),
                      ),
                    );
                  const exigirSessaoVigente = Effect.gen(function* () {
                    const vigente = yield* sessaoVigente();
                    if (
                      vigente === null ||
                      vigente.empresaId !== context.empresaId ||
                      vigente.usuarioId !== context.usuarioId ||
                      !vigente.papeis.includes("aluno")
                    ) {
                      return yield* recusarComAuditoria(
                        vigente === null
                          ? errors.NAO_AUTENTICADO()
                          : errors.SEM_PERMISSAO(),
                        auditar(
                          context,
                          "acesso_negado",
                          politicaPerfil.recurso,
                        ),
                      );
                    }
                  });
                  yield* exigirSessaoVigente;
                  const fonte = yield* lerFontes();
                  yield* auditarRevisao();
                  yield* exigirSessaoVigente;
                  return yield* executarPerfil(context, (tx) =>
                    Effect.gen(function* () {
                      yield* protegerTitular(tx);
                      const anterior = yield* bloquearPrioridade(
                        tx,
                        context,
                        new Date().toISOString(),
                      );
                      const revisao = yield* lerRevisaoPerfil(tx, context);
                      if (
                        revisao !== inicial.revisao ||
                        anterior.revisao !== inicial.prioridade
                      )
                        return yield* Effect.fail(errors.CONFLITO());
                      const regras = yield* lerRegras(tx, context.empresaId);
                      const atual = selecionarTrilhaParaPerfil(
                        perfil,
                        regras,
                        fonte.cursos,
                      );
                      if (
                        atual === null ||
                        atual.objetivoAplicado !== selecao.objetivoAplicado ||
                        atual.pilar !== selecao.pilar ||
                        atual.sugestao.cursoId !== selecao.sugestao.cursoId ||
                        atual.sugestao.jornadaId !==
                          selecao.sugestao.jornadaId ||
                        atual.sugestao.origem.definidaPor !==
                          selecao.sugestao.origem.definidaPor ||
                        atual.sugestao.origem.textoVisivel !==
                          selecao.sugestao.origem.textoVisivel
                      )
                        return yield* Effect.fail(errors.CONFLITO());
                      const agora = new Date().toISOString();
                      const respondidoEm = proximaRevisao(revisao, agora);
                      yield* gravarPerfil(tx, context, perfil, respondidoEm);
                      const sinais = yield* lerSinais(tx, context);
                      const decisao = decidirRecomendacao({
                        ...fonte,
                        perfil,
                        regras,
                        sinais,
                        agora,
                      });
                      const saida = yield* registrarPrioridade(
                        tx,
                        context,
                        anterior,
                        decisao.prioridade,
                        agora,
                      );
                      return {
                        resultado: {
                          perfil,
                          sugestao: {
                            cursoId: atual.sugestao.cursoId,
                            jornadaId: atual.sugestao.jornadaId,
                            origem: atual.sugestao.origem,
                            motivo: texto,
                          },
                        },
                        saida: saida === null ? null : saida.id,
                      };
                    }),
                  );
                }),
              ),
            ),
            Effect.catchIf(
              (cause) => cause instanceof TitularPerfilRemovido,
              (cause) =>
                recusarComAuditoria(
                  errors.SEM_PERMISSAO({ cause }),
                  auditar(context, "acesso_negado", politicaPerfil.recurso),
                ),
            ),
            (efeito) => noContrato(efeito, errors),
          ),
          { signal },
        ),
    ),
  };
};
