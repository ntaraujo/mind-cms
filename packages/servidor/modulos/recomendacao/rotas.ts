import {
  decidirRecomendacao,
  eventoDominioIdSchema,
  type AlunoPertenceAMinhaEmpresaCliente,
  atribuicoesParaRecomendacao,
  origemDeProgressoNoInicio,
  acaoDoApliquePublicado,
  aulasParaLembreteDeReflexao,
  type ConclusaoAula,
  recomendadosParaInicio,
  selecionarContinuacaoDoInicio,
  errosRecomendacao,
  recomendacaoContrato,
  type ClienteContrato,
  type AulaComContexto,
  type AulaId,
  type ContextoAutenticado,
  type CursoParaContinuacao,
  type EventoAoVivoResumo,
  type InicioAluno,
  type JornadaComCursos,
  type MeuProgresso,
  type MinhaConfiguracao,
  type Origem,
  type PerfilInicial,
  type ResultadoPerfilInicial,
  type PerfilAluno,
  type UsuarioId,
} from "@mind/contrato";
import { Cause, Clock, Effect } from "effect";
import { ORPCError } from "@orpc/server";

import type { criarServicoBanco } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { FalhaModeloRecomendacao, type ModeloRecomendacao } from "./modelo";
import { recalcularPrioridade } from "./recalculo";
import { gravarPerfil, lerDadosRecomendacao, lerPerfil } from "./repositorio";

interface FontesDoAluno {
  readonly jornadas: readonly JornadaComCursos[];
  readonly progresso: MeuProgresso;
  readonly agenda: readonly EventoAoVivoResumo[];
}

interface CursoNaProjecao extends CursoParaContinuacao {
  readonly aulasConcluidas: number;
  readonly totalAulas: number;
}

type ProgressoNaProjecao = {
  readonly cursos: readonly CursoNaProjecao[];
  readonly aulasRefletidas: readonly AulaId[];
  readonly conclusoesAulas: readonly ConclusaoAula[];
};

interface FontesDaProjecao {
  readonly jornadas: readonly JornadaComCursos[];
  readonly progresso: ProgressoNaProjecao;
  readonly agenda: readonly EventoAoVivoResumo[];
}

/** Fonte administrativa explícita: o ator real não é substituído pelo aluno. */
export interface FontesRecomendacaoAdministrativa {
  readonly alunoPertenceAMinhaEmpresa: (
    ator: ContextoAutenticado,
  ) => AlunoPertenceAMinhaEmpresaCliente;
  readonly ler: (
    ator: ContextoAutenticado,
    alunoId: UsuarioId,
  ) => Effect.Effect<
    FontesDaProjecao & {
      readonly configuracao: Pick<
        MinhaConfiguracao,
        "obrigatorios" | "prioridades"
      >;
    },
    Error
  >;
  readonly aula: (
    ator: ContextoAutenticado,
    alunoId: UsuarioId,
    aulaId: AulaId,
  ) => Effect.Effect<AulaComContexto, Error>;
}

const prepararProjecaoPropria = ({
  progresso,
  ...entradas
}: FontesDoAluno): FontesDaProjecao => ({
  ...entradas,
  progresso: {
    cursos: progresso.cursos,
    aulasRefletidas: progresso.reflexoes.map(({ aulaId }) => aulaId),
    conclusoesAulas: progresso.conclusoesAulas,
  },
});

export interface FontesRecomendacao {
  readonly configuracao: (
    contexto: ContextoAutenticado,
  ) => Pick<ClienteContrato["configuracao"], "minhaConfiguracao">;
  readonly ler: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<FontesDoAluno, Error>;
  readonly aula: (
    contexto: ContextoAutenticado,
    aulaId: AulaId,
  ) => Effect.Effect<AulaComContexto, Error>;
}

const origemAgenda: Origem = {
  camada: "empresa",
  definidaPor: "agenda da empresa",
  textoVisivel: null,
};

const gerarInicio = (
  obterAula: (aulaId: AulaId) => Effect.Effect<AulaComContexto, Error>,
  entradas: FontesDaProjecao,
  decisao: ReturnType<typeof decidirRecomendacao>,
  agora: string,
) =>
  Effect.gen(function* () {
    const cursosVisiveis = new Set(
      entradas.jornadas.flatMap(({ cursos }) => cursos.map(({ id }) => id)),
    );
    const aulasVisiveis = new Map(
      entradas.progresso.cursos
        .filter(({ cursoId }) => cursosVisiveis.has(cursoId))
        .flatMap(({ cursoId, aulas }) =>
          aulas
            .filter(({ situacao }) => situacao === "concluida")
            .map(({ aulaId }): [AulaId, CursoParaContinuacao["cursoId"]] => [
              aulaId,
              cursoId,
            ]),
        ),
    );
    const continuar = selecionarContinuacaoDoInicio(
      entradas.progresso.cursos,
      cursosVisiveis,
    );
    const candidatas = aulasParaLembreteDeReflexao(
      entradas.progresso.conclusoesAulas.filter(({ aulaId }) =>
        aulasVisiveis.has(aulaId),
      ),
      new Set(entradas.progresso.aulasRefletidas),
      new Date(agora),
    );
    let lembreteReflexao: InicioAluno["lembreteReflexao"] = null;
    for (const aulaId of candidatas) {
      const cursoId = aulasVisiveis.get(aulaId);
      if (cursoId === undefined) continue;
      const { aula } = yield* obterAula(aulaId).pipe(
        Effect.timeout("10 seconds"),
      );
      const acao = acaoDoApliquePublicado(aula);
      if (acao === null) continue;
      lembreteReflexao = {
        aulaId,
        cursoId,
        acao,
        origem: origemDeProgressoNoInicio,
      };
      break;
    }

    const [evento] = entradas.agenda
      .filter((e) => e.inicio >= agora)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
    return {
      obrigatorios: decisao.obrigatorios,
      recomendados: recomendadosParaInicio(decisao.recomendados),
      continuar,
      lembreteReflexao,
      proximoEvento:
        evento === undefined ? null : { evento, origem: origemAgenda },
    } satisfies InicioAluno;
  });

const executar = <A, E>(operacao: Effect.Effect<A, E>) =>
  Effect.runPromise(
    operacao.pipe(
      Effect.mapError((causa) => {
        if (causa instanceof ORPCError) return causa;
        if (
          Cause.isTimeoutError(causa) ||
          (causa instanceof FalhaModeloRecomendacao &&
            Cause.isTimeoutError(causa.causa))
        )
          return new ORPCError("RECOMENDACAO_PRAZO_EXCEDIDO", {
            ...errosRecomendacao.RECOMENDACAO_PRAZO_EXCEDIDO,
            defined: true,
            cause: causa,
          });
        return new ORPCError("RECOMENDACAO_INDISPONIVEL", {
          ...errosRecomendacao.RECOMENDACAO_INDISPONIVEL,
          defined: true,
          cause: causa,
        });
      }),
    ),
  );

const dadosDeOrdenacao = ({ progresso }: FontesDaProjecao) => ({
  concluidos: new Set(
    progresso.cursos
      .filter(
        ({ aulasConcluidas, totalAulas }) => aulasConcluidas === totalAulas,
      )
      .map(({ cursoId }) => cursoId),
  ),
  iniciados: new Set(
    progresso.cursos
      .filter(({ ultimaAtividadeEm }) => ultimaAtividadeEm !== null)
      .map(({ cursoId }) => cursoId),
  ),
});

export const criarRotasRecomendacao = (
  { autenticada }: Pick<ReturnType<typeof criarDefinidores>, "autenticada">,
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  fontes: FontesRecomendacao,
  modelo: ModeloRecomendacao,
  fontesAdministrativas: FontesRecomendacaoAdministrativa,
) => {
  const lerAtribuicoes = (
    contexto: ContextoAutenticado,
    { jornadas }: Pick<FontesDaProjecao, "jornadas">,
  ) =>
    Effect.tryPromise({
      try: () => fontes.configuracao(contexto).minhaConfiguracao({}),
      catch: (causa) =>
        new Error("Falha na leitura da configuração do aluno", {
          cause: causa,
        }),
    }).pipe(
      Effect.timeout("10 seconds"),
      Effect.map((configuracao) =>
        atribuicoesParaRecomendacao(
          configuracao,
          jornadas.flatMap(({ cursos }) => cursos),
        ),
      ),
    );

  const carregarPropria = (contexto: ContextoAutenticado) =>
    Effect.gen(function* () {
      const entradas = prepararProjecaoPropria(
        yield* fontes.ler(contexto).pipe(Effect.timeout("10 seconds")),
      );
      return {
        entradas,
        atribuicoes: yield* lerAtribuicoes(contexto, entradas),
      };
    });

  const carregarAdministrativa = (
    ator: ContextoAutenticado,
    alunoId: UsuarioId,
  ) =>
    fontesAdministrativas.ler(ator, alunoId).pipe(
      Effect.timeout("10 seconds"),
      Effect.map(({ configuracao, ...entradas }) => ({
        entradas,
        atribuicoes: atribuicoesParaRecomendacao(
          configuracao,
          entradas.jornadas.flatMap(({ cursos }) => cursos),
        ),
      })),
    );

  const calcular = <E>(
    ator: ContextoAutenticado,
    alunoId: UsuarioId,
    carregar: Effect.Effect<
      {
        readonly entradas: FontesDaProjecao;
        readonly atribuicoes: ReturnType<typeof atribuicoesParaRecomendacao>;
      },
      E
    >,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const agora = new Date(yield* Clock.currentTimeMillis).toISOString();
        const { entradas, atribuicoes } = yield* carregar;
        const recorte = { empresaId: ator.empresaId, usuarioId: alunoId };
        const banco = yield* abrirBanco;
        const decisao = yield* banco.executar(ator, (tx) =>
          Effect.gen(function* () {
            const dados = yield* lerDadosRecomendacao(tx, recorte);
            const perfil = yield* lerPerfil(tx, recorte);
            return decidirRecomendacao({
              ...entradas,
              atribuicoes,
              ...dados,
              ...dadosDeOrdenacao(entradas),
              perfil,
              agora,
            });
          }),
        );
        return { entradas, agora, decisao };
      }),
    );

  const calcularPropria = (contexto: ContextoAutenticado) =>
    calcular(contexto, contexto.usuarioId, carregarPropria(contexto));

  type RecursoAdministrativo =
    "recomendacao.inicioDoAluno" | "recomendacao.ordemCatalogoDoAluno";

  const auditar = (
    ator: ContextoAutenticado,
    recurso: RecursoAdministrativo,
    acao: "leitura_sensivel" | "acesso_negado",
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco;
        const ocorridoEm = new Date(
          yield* Clock.currentTimeMillis,
        ).toISOString();
        yield* banco.executar(ator, ({ registrarEvento }) =>
          registrarEvento({
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "auditoria.registro_solicitado",
            empresa: ator.empresaId,
            ocorridoEm,
            versao: 1,
            payload: { usuarioId: ator.usuarioId, recurso, acao },
          }),
        );
      }),
    );

  const calcularAdministrativa = (
    ator: ContextoAutenticado,
    alunoId: UsuarioId,
    recurso: RecursoAdministrativo,
    semPermissao: () => ORPCError<string, object>,
    naoEncontrado: () => ORPCError<string, object>,
  ) =>
    Effect.gen(function* () {
      if (!ator.papeis.includes("admin")) {
        yield* auditar(ator, recurso, "acesso_negado");
        return yield* Effect.fail(semPermissao());
      }
      const pertence = yield* Effect.tryPromise({
        try: (signal) =>
          fontesAdministrativas.alunoPertenceAMinhaEmpresa(ator)(
            { usuarioId: alunoId },
            { signal },
          ),
        catch: (causa) =>
          new Error("Falha na leitura de vínculo do aluno na Identidade", {
            cause: causa,
          }),
      }).pipe(Effect.timeout("10 seconds"));
      if (!pertence) {
        yield* auditar(ator, recurso, "acesso_negado");
        return yield* Effect.fail(naoEncontrado());
      }
      return yield* calcular(
        ator,
        alunoId,
        carregarAdministrativa(ator, alunoId),
      );
    });

  return {
    inicioDoAluno: autenticada(recomendacaoContrato.inicioDoAluno).handler(
      ({ context, input, errors }) =>
        executar(
          calcularAdministrativa(
            context,
            input.usuarioId,
            "recomendacao.inicioDoAluno",
            errors.SEM_PERMISSAO,
            errors.NAO_ENCONTRADO,
          ).pipe(
            Effect.flatMap(({ entradas, decisao, agora }) =>
              gerarInicio(
                (aulaId) =>
                  fontesAdministrativas.aula(context, input.usuarioId, aulaId),
                entradas,
                decisao,
                agora,
              ),
            ),
            Effect.tap(() =>
              auditar(
                context,
                "recomendacao.inicioDoAluno",
                "leitura_sensivel",
              ),
            ),
          ),
        ),
    ),
    ordemCatalogoDoAluno: autenticada(
      recomendacaoContrato.ordemCatalogoDoAluno,
    ).handler(({ context, input, errors }) =>
      executar(
        calcularAdministrativa(
          context,
          input.usuarioId,
          "recomendacao.ordemCatalogoDoAluno",
          errors.SEM_PERMISSAO,
          errors.NAO_ENCONTRADO,
        ).pipe(
          Effect.map(({ decisao }) => decisao.ordem),
          Effect.tap(() =>
            auditar(
              context,
              "recomendacao.ordemCatalogoDoAluno",
              "leitura_sensivel",
            ),
          ),
        ),
      ),
    ),
    perfilInicial: autenticada(recomendacaoContrato.perfilInicial).handler(
      ({ context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return executar(
          Effect.scoped(
            Effect.gen(function* () {
              const banco = yield* abrirBanco;
              const perfil = yield* banco.executar(context, (tx) =>
                lerPerfil(tx, context),
              );
              const valor: PerfilInicial =
                perfil === null
                  ? { estado: "pendente" }
                  : { estado: "respondido", perfil };
              return valor;
            }),
          ),
        );
      },
    ),
    responderPerfilInicial: autenticada(
      recomendacaoContrato.responderPerfilInicial,
    ).handler(({ context, input, errors }) => {
      if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
      return executar(
        Effect.scoped(
          Effect.gen(function* () {
            const agora = new Date(
              yield* Clock.currentTimeMillis,
            ).toISOString();
            const entradas = yield* fontes
              .ler(context)
              .pipe(Effect.timeout("10 seconds"));
            const atribuicoes = yield* lerAtribuicoes(context, entradas);
            const tema =
              input.desafio === null
                ? null
                : yield* modelo.classificarDesafio(input.desafio);
            const perfil: PerfilAluno = {
              cargo: input.cargo,
              lidera: input.lidera,
              objetivos: input.objetivos,
              tema,
            };
            const banco = yield* abrirBanco;
            const dados = yield* banco.executar(context, (tx) =>
              lerDadosRecomendacao(tx, context),
            );
            const decisao = decidirRecomendacao({
              ...entradas,
              atribuicoes,
              ...dados,
              ...dadosDeOrdenacao(prepararProjecaoPropria(entradas)),
              perfil,
              agora,
            });
            const [escolhida] = decisao.recomendados;
            if (escolhida === undefined)
              return yield* Effect.fail(
                errors.CONFLITO({
                  message:
                    "Nenhuma regra aplicável ao catálogo contratado encontrou uma sugestão",
                }),
              );
            const curso = entradas.jornadas
              .flatMap(({ cursos }) => cursos)
              .find(({ id }) => id === escolhida.cursoId);
            if (curso === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const motivo = yield* modelo.justificar({
              base: escolhida.motivo,
              objetivos: perfil.objetivos,
              tema,
            });
            yield* banco.executar(context, (tx) =>
              Effect.gen(function* () {
                const prioridade = yield* recalcularPrioridade(
                  tx,
                  context,
                  () =>
                    Effect.gen(function* () {
                      const { entradas, atribuicoes } =
                        yield* carregarPropria(context);
                      const respondidoEm = new Date(
                        yield* Clock.currentTimeMillis,
                      ).toISOString();
                      yield* gravarPerfil(tx, context, respondidoEm, perfil);
                      return {
                        jornadas: entradas.jornadas,
                        atribuicoes,
                        ...dadosDeOrdenacao(entradas),
                      };
                    }),
                );
                if (prioridade !== null) yield* tx.registrarEvento(prioridade);
              }),
            );
            return {
              perfil,
              sugestao: {
                cursoId: curso.id,
                jornadaId: curso.jornadaId,
                motivo,
                origem:
                  "tipo" in escolhida.origem
                    ? escolhida.origem
                    : { ...escolhida.origem, textoVisivel: motivo },
              },
            } satisfies ResultadoPerfilInicial;
          }),
        ),
      );
    }),
    porQue: autenticada(recomendacaoContrato.porQue).handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        const { decisao } = await executar(calcularPropria(context));
        const curso = decisao.ordem.cursos.find(
          ({ cursoId }) => cursoId === input.cursoId,
        );
        if (curso === undefined) throw errors.NAO_ENCONTRADO();
        return {
          cursoId: curso.cursoId,
          textoVisivel: curso.origem.textoVisivel,
        };
      },
    ),
    inicio: autenticada(recomendacaoContrato.inicio).handler(
      ({ context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return executar(
          calcularPropria(context).pipe(
            Effect.flatMap(({ entradas, decisao, agora }) =>
              gerarInicio(
                (aulaId) => fontes.aula(context, aulaId),
                entradas,
                decisao,
                agora,
              ),
            ),
          ),
        );
      },
    ),
    ordemCatalogo: autenticada(recomendacaoContrato.ordemCatalogo).handler(
      ({ context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return executar(
          calcularPropria(context).pipe(
            Effect.map(({ decisao }) => decisao.ordem),
          ),
        );
      },
    ),
  };
};
