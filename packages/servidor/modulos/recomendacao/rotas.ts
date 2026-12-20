import {
  aplicarMascaramento,
  contrato,
  eventoDominioIdSchema,
  justificativaPerfilSchema,
  temaDesafioSchema,
  type ContextoAutenticado,
  type AcaoAuditoria,
  type EventoDominioId,
  type InicioAluno,
  type PerfilAluno,
  type ResultadoPerfilInicial,
  type TemaDesafio,
  type UsuarioId,
} from "@mind/contrato";
import { implement } from "@orpc/server";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { ResolvedorContextos } from "../../src/rotas/contexto";
import {
  decidirRecomendacao,
  selecionarTrilhaParaPerfil,
  type CursoRecomendacao,
  type DadosRecomendacao,
} from "./decisao";
import {
  bloquearPrioridade,
  gravarPerfil,
  lerPerfil,
  lerRegras,
  lerSinais,
  registrarPrioridade,
} from "./repositorio";

export interface FontesRecomendacao {
  readonly ler: (
    ator: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<
    {
      readonly cursos: readonly CursoRecomendacao[];
      readonly obrigatorios: DadosRecomendacao["obrigatorios"];
      readonly prioridades: DadosRecomendacao["prioridades"];
      readonly iniciados: ReadonlySet<CursoRecomendacao["cursoId"]>;
      readonly concluidos: ReadonlySet<CursoRecomendacao["cursoId"]>;
      readonly continuar: InicioAluno["continuar"];
      readonly proximoEvento: InicioAluno["proximoEvento"];
      readonly lembreteReflexao: InicioAluno["lembreteReflexao"];
    },
    Error
  >;
  readonly alunoAtivo: (
    ator: ContextoAutenticado,
    usuarioId: UsuarioId,
  ) => Effect.Effect<boolean, Error>;
}

export interface ModeloRecomendacao {
  readonly classificar: (
    textoMascarado: string,
  ) => Effect.Effect<TemaDesafio | null, Error>;
  readonly justificar: (dados: {
    readonly cargoMascarado: string;
    readonly lidera: PerfilAluno["lidera"];
    readonly objetivos: PerfilAluno["objetivos"];
    readonly tema: PerfilAluno["tema"];
    readonly motivoMascarado: string;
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
        const fonte = yield* fontes.ler(contexto, aluno);
        const banco = yield* abrirBanco;
        return yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const alvo = { empresaId: contexto.empresaId, usuarioId: aluno };
            const [perfil, regras, sinais] = yield* Effect.all([
              lerPerfil(tx, alvo),
              lerRegras(tx, alvo.empresaId),
              lerSinais(tx, alvo),
            ]);
            const decisao = decidirRecomendacao({
              ...fonte,
              perfil,
              regras,
              sinais,
              agora: new Date().toISOString(),
            });
            return {
              inicio: {
                obrigatorios: decisao.obrigatorios,
                recomendados: decisao.recomendados.slice(0, 3),
                continuar: fonte.continuar,
                proximoEvento: fonte.proximoEvento,
                lembreteReflexao: fonte.lembreteReflexao,
              },
              ordem: decisao.catalogo,
            };
          }),
        );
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
  return {
    inicio: rotas.inicio.handler(async ({ context, errors }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return (await Effect.runPromise(projetar(context, context.usuarioId)))
        .inicio;
    }),
    ordemCatalogo: rotas.ordemCatalogo.handler(async ({ context, errors }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return (await Effect.runPromise(projetar(context, context.usuarioId)))
        .ordem;
    }),
    inicioDoAluno: rotas.inicioDoAluno.handler(
      async ({ context, input, errors }) => {
        if (
          !context.papeis.includes("admin") &&
          !context.papeis.includes("plataforma")
        ) {
          await Effect.runPromise(
            auditar(context, "acesso_negado", "recomendacao.inicioDoAluno"),
          );
          throw errors.SEM_PERMISSAO();
        }
        if (
          !(await Effect.runPromise(
            fontes.alunoAtivo(context, input.usuarioId),
          ))
        ) {
          await Effect.runPromise(
            auditar(context, "acesso_negado", "recomendacao.inicioDoAluno"),
          );
          throw errors.NAO_ENCONTRADO();
        }
        await Effect.runPromise(
          auditar(context, "leitura_sensivel", "recomendacao.inicioDoAluno"),
        );
        return (await Effect.runPromise(projetar(context, input.usuarioId)))
          .inicio;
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
            ),
          );
          throw errors.SEM_PERMISSAO();
        }
        if (
          !(await Effect.runPromise(
            fontes.alunoAtivo(context, input.usuarioId),
          ))
        ) {
          await Effect.runPromise(
            auditar(
              context,
              "acesso_negado",
              "recomendacao.ordemCatalogoDoAluno",
            ),
          );
          throw errors.NAO_ENCONTRADO();
        }
        await Effect.runPromise(
          auditar(
            context,
            "leitura_sensivel",
            "recomendacao.ordemCatalogoDoAluno",
          ),
        );
        return (await Effect.runPromise(projetar(context, input.usuarioId)))
          .ordem;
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
                      .pipe(Effect.timeout("10 seconds"));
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
                    .pipe(Effect.timeout("10 seconds"));
                  const regras = yield* lerRegras(tx, context.empresaId);
                  const sugestao = selecionarTrilhaParaPerfil(
                    perfil,
                    regras,
                    fonte.cursos,
                  );
                  if (sugestao === null)
                    return yield* Effect.fail(
                      errors.REGRA_RECOMENDACAO_INDISPONIVEL(),
                    );
                  const texto = yield* modelo
                    .justificar({
                      cargoMascarado: aplicarMascaramento(perfil.cargo).saida
                        .texto,
                      lidera: perfil.lidera,
                      objetivos: perfil.objetivos,
                      tema: perfil.tema,
                      motivoMascarado: aplicarMascaramento(sugestao.motivo)
                        .saida.texto,
                    })
                    .pipe(Effect.timeout("10 seconds"));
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
                      sugestao: { ...sugestao, motivo: motivo.data },
                    },
                    saida: saida === null ? null : saida.id,
                  };
                }),
              );
            }),
          ),
        );
      },
    ),
  };
};
