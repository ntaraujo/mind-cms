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
  projetarRecomendacao,
  type FontesRecomendacao,
} from "./projecao";
import { FalhaDependenciaRecomendacao, PrazoRecomendacao } from "./erros";
import {
  bloquearPrioridade,
  gravarPerfil,
  lerPerfil,
  lerRegras,
  lerSinais,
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
  (typeof contrato.recomendacao.inicioDoAluno)["~orpc"]["errorMap"]
>;

export const criarRotasRecomendacao = (
  resolver: ResolvedorContextos,
  { abrirBanco, fontes, modelo, executarPerfil }: DependenciasRecomendacao,
) => {
  const rotas = implement(
    contrato.recomendacao satisfies import("@mind/contrato").RotasComAuditoriaPropria,
  ).use(exigirSessao(resolver));
  const projetar = (contexto: ContextoAutenticado, aluno: UsuarioId) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco;
        return yield* projetarRecomendacao(banco, fontes, contexto, aluno);
      }),
    );
  const auditar = (
    contexto: ContextoAutenticado,
    acao: AcaoAuditoria,
    recurso: `recomendacao.${keyof typeof contrato.recomendacao}`,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco;
        yield* banco.executar(contexto, (tx) =>
          tx.registrarEvento({
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "auditoria.registro_solicitado",
            versao: 1,
            empresa: contexto.empresaId,
            ocorridoEm: new Date().toISOString(),
            payload: { usuarioId: contexto.usuarioId, acao, recurso },
          }),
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
   * empresa; a negação e a leitura ficam auditadas.
   */
  const projetarOutroAluno = (
    context: ContextoAutenticado,
    aluno: UsuarioId,
    recurso: "recomendacao.inicioDoAluno" | "recomendacao.ordemCatalogoDoAluno",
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
            auditar(context, "acesso_negado", recurso),
          );
        }
        if (!(yield* alunoAtivo(context, aluno))) {
          return yield* recusarComAuditoria(
            errors.NAO_ENCONTRADO(),
            auditar(context, "acesso_negado", recurso),
          );
        }
        yield* auditar(context, "leitura_sensivel", recurso);
        return yield* projetar(context, aluno);
      }),
      errors,
    );
  const exigirAluno = (
    context: ContextoAutenticado,
    recurso: keyof typeof contrato.recomendacao,
    errors: Pick<ErrosRecomendacao, "SEM_PERMISSAO">,
  ) =>
    Effect.gen(function* () {
      const politica = contrato.recomendacao[recurso][marcaAuditoria];
      if (!context.papeis.includes("aluno"))
        return yield* recusarComAuditoria(
          errors.SEM_PERMISSAO(),
          auditar(context, "acesso_negado", politica.recurso),
        );
      if (politica.leitura === "dominio")
        yield* auditar(context, "leitura_sensivel", politica.recurso);
    });
  return {
    inicio: rotas.inicio.handler(({ context, errors }) =>
      Effect.runPromise(
        exigirAluno(context, "inicio", errors).pipe(
          Effect.andThen(
            noContrato(
              Effect.gen(function* () {
                const projecao = yield* projetar(context, context.usuarioId);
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
        exigirAluno(context, "ordemCatalogo", errors).pipe(
          Effect.andThen(
            noContrato(projetar(context, context.usuarioId), errors),
          ),
          Effect.map((projecao) => projecao.ordem),
        ),
      ),
    ),
    inicioDoAluno: rotas.inicioDoAluno.handler(({ context, input, errors }) =>
      Effect.runPromise(
        projetarOutroAluno(
          context,
          input.usuarioId,
          "recomendacao.inicioDoAluno",
          errors,
        ).pipe(Effect.map((projecao) => projecao.inicio)),
      ),
    ),
    ordemCatalogoDoAluno: rotas.ordemCatalogoDoAluno.handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          projetarOutroAluno(
            context,
            input.usuarioId,
            "recomendacao.ordemCatalogoDoAluno",
            errors,
          ).pipe(Effect.map((projecao) => projecao.ordem)),
        ),
    ),
    perfilInicial: rotas.perfilInicial.handler(({ context, errors }) =>
      Effect.runPromise(
        exigirAluno(context, "perfilInicial", errors).pipe(
          Effect.andThen(
            Effect.scoped(
              Effect.gen(function* () {
                const banco = yield* abrirBanco;
                return yield* banco.executar(context, (tx) =>
                  lerPerfil(tx, context),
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
      ({ context, input, errors }) =>
        Effect.runPromise(
          exigirAluno(context, "responderPerfilInicial", errors).pipe(
            Effect.andThen(
              Effect.scoped(
                Effect.gen(function* () {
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
                  return yield* executarPerfil(context, (tx) =>
                    Effect.gen(function* () {
                      const anterior = yield* bloquearPrioridade(
                        tx,
                        context,
                        new Date().toISOString(),
                      );
                      const fonte = yield* fontes
                        .ler(context, context.usuarioId)
                        .pipe(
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
                      const regras = yield* lerRegras(tx, context.empresaId);
                      const selecao = selecionarTrilhaParaPerfil(
                        perfil,
                        regras,
                        fonte.cursos,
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
                      const agora = new Date().toISOString();
                      yield* gravarPerfil(tx, context, perfil, agora);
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
                          sugestao: { ...selecao.sugestao, motivo: texto },
                        },
                        saida: saida === null ? null : saida.id,
                      };
                    }),
                  );
                }),
              ),
            ),
            (efeito) => noContrato(efeito, errors),
          ),
        ),
    ),
  };
};
