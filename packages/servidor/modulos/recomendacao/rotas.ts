import {
  aplicarMascaramento,
  contrato,
  eventoDominioIdSchema,
  justificativaPerfilSchema,
  temaDesafioSchema,
  type ContextoAutenticado,
  type AcaoAuditoria,
  type EventoDominioId,
  type PerfilAluno,
  type ResultadoPerfilInicial,
  type TemaDesafio,
  type UsuarioId,
} from "@mind/contrato";
import { implement } from "@orpc/server";
import { Cause, Effect } from "effect";

import {
  FalhaBloqueioBanco,
  type BancoComContexto,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import type { ResolvedorContextos } from "../../src/rotas/contexto";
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

export const criarRotasRecomendacao = (
  resolver: ResolvedorContextos,
  { abrirBanco, fontes, modelo, executarPerfil }: DependenciasRecomendacao,
) => {
  const rotas = implement(contrato.recomendacao).use(
    async ({ errors, next }) => {
      const contexto = await resolver.autenticado();
      if (contexto === null) throw errors.NAO_AUTENTICADO();
      return next({ context: contexto });
    },
  );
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
    recurso: "recomendacao.inicioDoAluno" | "recomendacao.ordemCatalogoDoAluno",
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
  return {
    inicio: rotas.inicio.handler(async ({ context, errors }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return await Effect.runPromise(
        projetar(context, context.usuarioId).pipe(
          Effect.flatMap((projecao) =>
            lerLembreteTitular(fontes, context).pipe(
              Effect.map((lembreteReflexao) => ({
                ...projecao.inicio,
                lembreteReflexao,
              })),
            ),
          ),
          Effect.catchIf(
            (cause) => cause instanceof FalhaBloqueioBanco,
            (cause) =>
              Effect.fail(errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause })),
          ),
          Effect.catchIf(
            (cause) => cause instanceof PrazoRecomendacao,
            (cause) =>
              Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
          ),
          Effect.catchIf(
            (cause) => cause instanceof FalhaDependenciaRecomendacao,
            (cause) => Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
          ),
        ),
      );
    }),
    ordemCatalogo: rotas.ordemCatalogo.handler(async ({ context, errors }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return (
        await Effect.runPromise(
          projetar(context, context.usuarioId).pipe(
            Effect.catchIf(
              (cause) => cause instanceof FalhaBloqueioBanco,
              (cause) =>
                Effect.fail(
                  errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                ),
            ),
            Effect.catchIf(
              (cause) => cause instanceof PrazoRecomendacao,
              (cause) =>
                Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
            ),
            Effect.catchIf(
              (cause) => cause instanceof FalhaDependenciaRecomendacao,
              (cause) =>
                Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
            ),
          ),
        )
      ).ordem;
    }),
    inicioDoAluno: rotas.inicioDoAluno.handler(
      async ({ context, input, errors }) => {
        if (
          !context.papeis.includes("admin") &&
          !context.papeis.includes("plataforma")
        ) {
          await Effect.runPromise(
            auditar(
              context,
              "acesso_negado",
              "recomendacao.inicioDoAluno",
            ).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
            ),
          );
          throw errors.SEM_PERMISSAO();
        }
        if (
          !(await Effect.runPromise(
            alunoAtivo(context, input.usuarioId).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
              Effect.catchIf(
                (cause) => cause instanceof PrazoRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
              ),
              Effect.catchIf(
                (cause) => cause instanceof FalhaDependenciaRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
              ),
            ),
          ))
        ) {
          await Effect.runPromise(
            auditar(
              context,
              "acesso_negado",
              "recomendacao.inicioDoAluno",
            ).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
            ),
          );
          throw errors.NAO_ENCONTRADO();
        }
        await Effect.runPromise(
          auditar(
            context,
            "leitura_sensivel",
            "recomendacao.inicioDoAluno",
          ).pipe(
            Effect.catchIf(
              (cause) => cause instanceof FalhaBloqueioBanco,
              (cause) =>
                Effect.fail(
                  errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                ),
            ),
          ),
        );
        return (
          await Effect.runPromise(
            projetar(context, input.usuarioId).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
              Effect.catchIf(
                (cause) => cause instanceof PrazoRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
              ),
              Effect.catchIf(
                (cause) => cause instanceof FalhaDependenciaRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
              ),
            ),
          )
        ).inicio;
      },
    ),
    ordemCatalogoDoAluno: rotas.ordemCatalogoDoAluno.handler(
      async ({ context, input, errors }) => {
        if (
          !context.papeis.includes("admin") &&
          !context.papeis.includes("plataforma")
        ) {
          await Effect.runPromise(
            auditar(
              context,
              "acesso_negado",
              "recomendacao.ordemCatalogoDoAluno",
            ).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
            ),
          );
          throw errors.SEM_PERMISSAO();
        }
        if (
          !(await Effect.runPromise(
            alunoAtivo(context, input.usuarioId).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
              Effect.catchIf(
                (cause) => cause instanceof PrazoRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
              ),
              Effect.catchIf(
                (cause) => cause instanceof FalhaDependenciaRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
              ),
            ),
          ))
        ) {
          await Effect.runPromise(
            auditar(
              context,
              "acesso_negado",
              "recomendacao.ordemCatalogoDoAluno",
            ).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
            ),
          );
          throw errors.NAO_ENCONTRADO();
        }
        await Effect.runPromise(
          auditar(
            context,
            "leitura_sensivel",
            "recomendacao.ordemCatalogoDoAluno",
          ).pipe(
            Effect.catchIf(
              (cause) => cause instanceof FalhaBloqueioBanco,
              (cause) =>
                Effect.fail(
                  errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                ),
            ),
          ),
        );
        return (
          await Effect.runPromise(
            projetar(context, input.usuarioId).pipe(
              Effect.catchIf(
                (cause) => cause instanceof FalhaBloqueioBanco,
                (cause) =>
                  Effect.fail(
                    errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                  ),
              ),
              Effect.catchIf(
                (cause) => cause instanceof PrazoRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
              ),
              Effect.catchIf(
                (cause) => cause instanceof FalhaDependenciaRecomendacao,
                (cause) =>
                  Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
              ),
            ),
          )
        ).ordem;
      },
    ),
    perfilInicial: rotas.perfilInicial.handler(async ({ context, errors }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      const perfil = await Effect.runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const banco = yield* abrirBanco;
            return yield* banco.executar(context, (tx) =>
              lerPerfil(tx, context),
            );
          }),
        ).pipe(
          Effect.catchIf(
            (cause) => cause instanceof FalhaBloqueioBanco,
            (cause) =>
              Effect.fail(errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause })),
          ),
        ),
      );
      return perfil === null
        ? { estado: "pendente" }
        : { estado: "respondido", perfil };
    }),
    responderPerfilInicial: rotas.responderPerfilInicial.handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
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
              const temaDecodificado = temaDesafioSchema
                .nullable()
                .safeParse(classificacao);
              if (!temaDecodificado.success)
                return yield* Effect.fail(temaDecodificado.error);
              const perfil: PerfilAluno = {
                cargo: input.cargo,
                lidera: input.lidera,
                objetivos: input.objetivos,
                tema: temaDecodificado.data,
              };
              return yield* executarPerfil(context, (tx) =>
                Effect.gen(function* () {
                  yield* bloquearPrioridade(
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
                  const motivo = justificativaPerfilSchema.safeParse(texto);
                  if (!motivo.success) return yield* Effect.fail(motivo.error);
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
                    decisao.prioridade,
                    agora,
                  );
                  return {
                    resultado: {
                      perfil,
                      sugestao: { ...selecao.sugestao, motivo: motivo.data },
                    },
                    saida: saida === null ? null : saida.id,
                  };
                }),
              );
            }),
          ).pipe(
            Effect.catchIf(
              (cause) => cause instanceof FalhaBloqueioBanco,
              (cause) =>
                Effect.fail(
                  errors.RECOMENDACAO_BLOQUEIO_INDISPONIVEL({ cause }),
                ),
            ),
            Effect.catchIf(
              (cause) => cause instanceof PrazoRecomendacao,
              (cause) =>
                Effect.fail(errors.RECOMENDACAO_PRAZO_EXCEDIDO({ cause })),
            ),
            Effect.catchIf(
              (cause) => cause instanceof FalhaDependenciaRecomendacao,
              (cause) =>
                Effect.fail(errors.RECOMENDACAO_INDISPONIVEL({ cause })),
            ),
          ),
        );
      },
    ),
  };
};
