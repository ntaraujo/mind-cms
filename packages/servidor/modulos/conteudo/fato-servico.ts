import {
  marcaAuditoria,
  conteudoFatoServicoContrato,
  FalhaNegacaoAuditada,
  type ClienteContrato,
  type ContextoInicialServico,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import { exigirLinha } from "./gestao";
import { leitura, prepararEscopoConteudo } from "./leitura";
import {
  aulasPublicadas,
  aulasTopologiaPublicada,
  cursosPublicados,
  modulosPublicados,
  versoesAula,
} from "./schema";

class EscopoConteudoNaoRetornado extends Data.TaggedError(
  "EscopoConteudoNaoRetornado",
)<{}> {}

const lerEscopoAnterior = (tx: TransacaoComContexto) =>
  Effect.gen(function* () {
    const resultado = yield* tx.consultas.execute<{
      plataforma: string | null;
      cursos: string | null;
      jornadas: string | null;
    }>(
      sql`select current_setting('app.conteudo_plataforma', true) as plataforma, current_setting('app.conteudo_cursos', true) as cursos, current_setting('app.conteudo_jornadas', true) as jornadas`,
    );
    const [escopo] = resultado.rows;
    if (escopo === undefined) return yield* new EscopoConteudoNaoRetornado();
    return escopo;
  });

const restaurarEscopo = (
  tx: TransacaoComContexto,
  escopo: Effect.Success<ReturnType<typeof lerEscopoAnterior>>,
) =>
  tx.consultas.execute(
    sql`select set_config('app.conteudo_plataforma', ${escopo.plataforma}, true), set_config('app.conteudo_cursos', ${escopo.cursos}, true), set_config('app.conteudo_jornadas', ${escopo.jornadas}, true)`,
  );

const negarAcesso = (
  auditar: ClienteContrato["privacidade"]["registrarAuditoriaServico"],
  recurso: `conteudoFatoServico.${keyof typeof conteudoFatoServicoContrato}`,
  negacao: FalhaNegacaoAuditada["negacao"],
) =>
  Effect.tryPromise({
    try: () => auditar({ acao: "acesso_negado", recurso }),
    catch: (cause) =>
      new ORPCError("INTERNAL_SERVER_ERROR", {
        cause: new FalhaNegacaoAuditada(
          negacao,
          new ORPCError("FALHA_AUDITORIA_LOCAL", { cause }),
        ),
      }),
  }).pipe(Effect.andThen(Effect.fail(negacao)));

export const criarRotasConteudoPorFato = (
  comServico: ReturnType<typeof criarDefinidores>["comServico"],
  transacaoDaCapacidade: (capacidade: object) => TransacaoComContexto | null,
  criarClientePacote: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["empresas"]["pacoteVigentePorFato"],
  criarClienteAuditoria: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["privacidade"]["registrarAuditoriaServico"],
) => ({
  presenca: comServico(conteudoFatoServicoContrato.presenca).handler(
    ({ context, errors, signal }) => {
      const negar = () =>
        negarAcesso(
          criarClienteAuditoria({
            capacidadeServico: context.capacidadeServico,
          }),
          conteudoFatoServicoContrato.presenca[marcaAuditoria].recurso,
          errors.SEM_PERMISSAO(),
        );
      const transacao =
        context.capacidadeServico === null
          ? null
          : transacaoDaCapacidade(context.capacidadeServico);
      if (
        transacao === null ||
        context.servico !== "progresso" ||
        context.fato.tipo !== "presenca.registrada" ||
        !("empresaId" in transacao.contexto) ||
        transacao.contexto.empresaId !== context.fato.empresa ||
        transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) ===
          null
      )
        return Effect.runPromise(negar());
      const lerPacote = Effect.tryPromise({
        try: () =>
          criarClientePacote({
            capacidadeServico: context.capacidadeServico,
          })(undefined, signal === undefined ? {} : { signal }),
        catch: (causa) => causa,
      });
      const { cursoId } = context.fato.payload;
      return Effect.runPromise(
        Effect.gen(function* () {
          const pacote = yield* lerPacote;
          if (
            context.capacidadeServico === null ||
            transacaoDaCapacidade(context.capacidadeServico) !== transacao
          )
            return yield* negar();
          return yield* transacao
            .transacaoAninhada((tx) =>
              Effect.gen(function* () {
                const escopoAnterior = yield* lerEscopoAnterior(tx);
                yield* prepararEscopoConteudo(tx, false, pacote);
                const linhas = yield* tx.consultas
                  .select({
                    id: aulasPublicadas.aulaId,
                    dados: versoesAula.dados,
                    curso: cursosPublicados.dados,
                  })
                  .from(cursosPublicados)
                  .innerJoin(
                    modulosPublicados,
                    eq(modulosPublicados.cursoId, cursosPublicados.id),
                  )
                  .innerJoin(
                    aulasTopologiaPublicada,
                    eq(aulasTopologiaPublicada.moduloId, modulosPublicados.id),
                  )
                  .innerJoin(
                    aulasPublicadas,
                    eq(aulasPublicadas.aulaId, aulasTopologiaPublicada.aulaId),
                  )
                  .innerJoin(
                    versoesAula,
                    and(
                      eq(versoesAula.id, aulasPublicadas.versaoId),
                      eq(versoesAula.aulaId, aulasPublicadas.aulaId),
                    ),
                  )
                  .where(eq(cursosPublicados.id, cursoId))
                  .orderBy(
                    asc(modulosPublicados.posicao),
                    asc(aulasTopologiaPublicada.posicao),
                  );
                const { curso } = yield* exigirLinha(linhas, "curso", cursoId);
                const jornada = yield* leitura(tx).jornadaParaConclusao(
                  curso.jornadaId,
                );
                const aulas = linhas.map(({ id, dados }) => {
                  const { tipo, duracaoMinutos } = dados;
                  if (tipo !== "video") return { id, tipo, duracaoMinutos };
                  const videos = dados.blocos.filter(
                    (bloco) => bloco.tipo === "video",
                  );
                  return {
                    id,
                    tipo,
                    duracaoMinutos,
                    duracaoSegundos:
                      videos.length === 0
                        ? null
                        : videos.reduce(
                            (total, video) => total + video.duracaoSegundos,
                            0,
                          ),
                  };
                });
                yield* restaurarEscopo(tx, escopoAnterior);
                return {
                  curso: {
                    id: cursoId,
                    jornadaId: curso.jornadaId,
                    titulo: curso.titulo,
                    aulas,
                  },
                  jornada,
                };
              }),
            )
            .pipe(
              Effect.catchTag("ConteudoNaoEncontrado", (cause) =>
                Effect.fail(errors.NAO_ENCONTRADO({ cause })),
              ),
            );
        }),
        { signal },
      );
    },
  ),
  lembretePorConclusao: comServico(
    conteudoFatoServicoContrato.lembretePorConclusao,
  ).handler(({ context, errors, signal }) => {
    const capacidade = context.capacidadeServico;
    const negar = () =>
      negarAcesso(
        criarClienteAuditoria({ capacidadeServico: capacidade }),
        conteudoFatoServicoContrato.lembretePorConclusao[marcaAuditoria]
          .recurso,
        errors.SEM_PERMISSAO(),
      );
    const transacao =
      capacidade === null ? null : transacaoDaCapacidade(capacidade);
    if (
      capacidade === null ||
      transacao === null ||
      context.servico !== "notificacoes" ||
      context.fato.tipo !== "aula.concluida" ||
      !("empresaId" in transacao.contexto) ||
      transacao.contexto.empresaId !== context.fato.empresa
    )
      return Effect.runPromise(negar());
    const lerPacote = Effect.tryPromise({
      try: () =>
        criarClientePacote({ capacidadeServico: capacidade })(
          undefined,
          signal === undefined ? {} : { signal },
        ),
      catch: (causa) => causa,
    });
    const { aulaId } = context.fato.payload;
    return Effect.runPromise(
      Effect.gen(function* () {
        const pacote = yield* lerPacote;
        if (transacaoDaCapacidade(capacidade) !== transacao)
          return yield* negar();
        return yield* transacao
          .transacaoAninhada((tx) =>
            Effect.gen(function* () {
              const escopoAnterior = yield* lerEscopoAnterior(tx);
              yield* prepararEscopoConteudo(tx, false, pacote);
              const { aula } = yield* leitura(tx).aula(aulaId);
              const aplique = aula.blocos.find(
                (bloco) => bloco.tipo === "aplique",
              );
              const paragrafo =
                aplique === undefined
                  ? undefined
                  : aplique.conteudo.find((no) => no.tipo === "paragrafo");
              yield* restaurarEscopo(tx, escopoAnterior);
              if (paragrafo === undefined) return null;
              const texto = paragrafo.trechos
                .map((trecho) => trecho.texto)
                .join("");
              const frase = /^.+?[.!?](?=\s|$)/.exec(texto);
              return {
                titulo: aula.titulo,
                acao: frase === null ? texto : frase[0],
              };
            }),
          )
          .pipe(
            Effect.catchTag("ConteudoNaoEncontrado", (cause) =>
              Effect.fail(errors.NAO_ENCONTRADO({ cause })),
            ),
          );
      }),
      { signal },
    );
  }),
  catalogo: comServico(conteudoFatoServicoContrato.catalogo).handler(
    ({ context, errors, signal }) => {
      const negar = () =>
        negarAcesso(
          criarClienteAuditoria({
            capacidadeServico: context.capacidadeServico,
          }),
          conteudoFatoServicoContrato.catalogo[marcaAuditoria].recurso,
          errors.SEM_PERMISSAO(),
        );
      const transacao =
        context.capacidadeServico === null
          ? null
          : transacaoDaCapacidade(context.capacidadeServico);
      if (
        transacao === null ||
        context.servico !== "recomendacao" ||
        ![
          "matricula.criada",
          "aula.concluida",
          "curso.concluido",
          "trilha.concluida",
          "sinal.recebido",
        ].includes(context.fato.tipo) ||
        !("empresaId" in transacao.contexto) ||
        transacao.contexto.empresaId !== context.fato.empresa ||
        transacao.autorizacao.autenticar(transacao.autorizacao.capacidade) ===
          null
      )
        return Effect.runPromise(negar());
      const lerPacote = Effect.tryPromise({
        try: () =>
          criarClientePacote({
            capacidadeServico: context.capacidadeServico,
          })(undefined, signal === undefined ? {} : { signal }),
        catch: (causa) => causa,
      });

      return Effect.runPromise(
        Effect.gen(function* () {
          const pacote = yield* lerPacote;
          if (
            context.capacidadeServico === null ||
            transacaoDaCapacidade(context.capacidadeServico) !== transacao
          )
            return yield* negar();
          return yield* transacao.transacaoAninhada((tx) =>
            Effect.gen(function* () {
              const escopoAnterior = yield* lerEscopoAnterior(tx);
              yield* prepararEscopoConteudo(tx, false, pacote);
              const catalogo = yield* leitura(tx).catalogo();
              yield* restaurarEscopo(tx, escopoAnterior);
              return catalogo;
            }),
          );
        }),
        { signal },
      );
    },
  ),
});
