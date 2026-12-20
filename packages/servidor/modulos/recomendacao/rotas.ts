import {
  decidirRecomendacao,
  atribuicoesParaRecomendacao,
  errosRecomendacao,
  recomendacaoContrato,
  type ClienteContrato,
  type AulaComContexto,
  type AulaId,
  type ContextoAutenticado,
  type EventoAoVivoResumo,
  type InicioAluno,
  type JornadaComCursos,
  type MeuProgresso,
  type Origem,
  type PerfilInicial,
  type ResultadoPerfilInicial,
  type PerfilAluno,
} from "@mind/contrato";
import { Cause, Clock, Effect } from "effect";
import { ORPCError } from "@orpc/server";

import type { criarServicoBanco } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { FalhaModeloRecomendacao, type ModeloRecomendacao } from "./modelo";
import {
  gravarPerfil,
  lerDadosRecomendacao,
  lerPerfil,
  registrarPrioridade,
} from "./repositorio";

interface FontesDoAluno {
  readonly jornadas: readonly JornadaComCursos[];
  readonly progresso: MeuProgresso;
  readonly agenda: readonly EventoAoVivoResumo[];
}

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

const origemProgresso: Origem = {
  camada: "aluno",
  definidaPor: "progresso",
  textoVisivel: null,
};

const origemAgenda: Origem = {
  camada: "empresa",
  definidaPor: "agenda da empresa",
  textoVisivel: null,
};

const ultimaAtividade = ({
  ultimaAtividadeEm,
}: MeuProgresso["cursos"][number]) =>
  ultimaAtividadeEm === null ? 0 : Date.parse(ultimaAtividadeEm);

const gerarInicio = (
  fontes: FontesRecomendacao,
  contexto: ContextoAutenticado,
  entradas: FontesDoAluno,
  decisao: ReturnType<typeof decidirRecomendacao>,
  agora: string,
) =>
  Effect.gen(function* () {
    const cursosVisiveis = new Set(
      entradas.jornadas.flatMap(({ cursos }) => cursos.map(({ id }) => id)),
    );
    const iniciados = entradas.progresso.cursos
      .filter((curso) => cursosVisiveis.has(curso.cursoId))
      .sort((a, b) => ultimaAtividade(b) - ultimaAtividade(a));

    let continuar: InicioAluno["continuar"] = null;
    for (const curso of iniciados) {
      if (curso.ultimaAtividadeEm === null) continue;
      const aula = curso.aulas.find(
        ({ situacao }) => situacao === "em_andamento",
      );
      const proxima =
        aula === undefined
          ? curso.aulas.find(({ situacao }) => situacao === "nao_iniciada")
          : aula;
      if (proxima === undefined) continue;
      continuar = {
        aulaId: proxima.aulaId,
        cursoId: curso.cursoId,
        origem: origemProgresso,
      };
      break;
    }

    const refletidas = new Set(
      entradas.progresso.reflexoes.map(({ aulaId }) => aulaId),
    );
    let lembreteReflexao: InicioAluno["lembreteReflexao"] = null;
    procura: for (const curso of iniciados) {
      for (const { aulaId, situacao } of [...curso.aulas].reverse()) {
        if (situacao !== "concluida" || refletidas.has(aulaId)) continue;
        const { aula } = yield* fontes
          .aula(contexto, aulaId)
          .pipe(Effect.timeout("10 seconds"));
        const bloco = aula.blocos.find(({ tipo }) => tipo === "aplique");
        if (bloco === undefined || bloco.tipo !== "aplique") continue;
        const acao = bloco.conteudo
          .flatMap((no) =>
            no.tipo === "lista"
              ? no.itens.flatMap((item) => item.map(({ texto }) => texto))
              : no.trechos.map(({ texto }) => texto),
          )
          .join(" ")
          .trim();
        if (acao.length === 0) continue;
        lembreteReflexao = {
          aulaId,
          cursoId: curso.cursoId,
          acao,
          origem: origemProgresso,
        };
        break procura;
      }
    }

    const [evento] = entradas.agenda
      .filter((e) => e.inicio >= agora)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
    return {
      obrigatorios: decisao.obrigatorios,
      recomendados: decisao.recomendados,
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

const dadosDeOrdenacao = ({ progresso }: FontesDoAluno) => ({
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
) => {
  const lerAtribuicoes = (contexto: ContextoAutenticado, entradas: FontesDoAluno) =>
    Effect.tryPromise({
      try: () => fontes.configuracao(contexto).minhaConfiguracao({}),
      catch: (causa) => new Error("Falha na leitura da configuração do aluno", { cause: causa }),
    }).pipe(
      Effect.timeout("10 seconds"),
      Effect.map((configuracao) =>
        atribuicoesParaRecomendacao(configuracao, entradas.jornadas.flatMap(({ cursos }) => cursos)),
      ),
    );

  const calcular = (contexto: ContextoAutenticado) =>
    Effect.scoped(
      Effect.gen(function* () {
        const agora = new Date(yield* Clock.currentTimeMillis).toISOString();
        const entradas = yield* fontes
          .ler(contexto)
          .pipe(Effect.timeout("10 seconds"));
        const atribuicoes = yield* lerAtribuicoes(contexto, entradas);
        const banco = yield* abrirBanco;
        const decisao = yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const dados = yield* lerDadosRecomendacao(tx, contexto);
            const perfil = yield* lerPerfil(tx, contexto);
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

  return {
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
              ...dadosDeOrdenacao(entradas),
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
                yield* gravarPerfil(tx, context, agora, perfil);
                yield* registrarPrioridade(
                  tx,
                  context,
                  agora,
                  decisao.primeiraPrioridade,
                );
              }),
            );
            return {
              perfil,
              sugestao: {
                cursoId: curso.id,
                jornadaId: curso.jornadaId,
                motivo,
                origem: "tipo" in escolhida.origem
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
        const { decisao } = await executar(calcular(context));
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
          calcular(context).pipe(
            Effect.flatMap(({ entradas, decisao, agora }) =>
              gerarInicio(fontes, context, entradas, decisao, agora),
            ),
          ),
        );
      },
    ),
    ordemCatalogo: autenticada(recomendacaoContrato.ordemCatalogo).handler(
      ({ context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return executar(
          calcular(context).pipe(Effect.map(({ decisao }) => decisao.ordem)),
        );
      },
    ),
  };
};
