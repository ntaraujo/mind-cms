import {
  calcularRespostasBemEstar,
  checkinIdSchema,
  eventoDominioIdSchema,
  minimoRespondentesBemEstar,
  pilarSchema,
  rotuloTemaBemEstar,
  sinalDeCheckinConfirmado,
  type AgregadosBemEstar,
  type ContextoAutenticado,
  type EvolucaoBemEstar,
  type FiltroAgregadosBemEstar,
  type JornadaId,
  type QuestionarioAtivo,
  type ResponderCheckin,
  type ResultadoPorPilarBemEstar,
  type UsuarioId,
} from "@mind/contrato";
import { and, asc, countDistinct, desc, eq, gte, lte } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";

import {
  ServicoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import {
  bemEstarCheckins,
  bemEstarConclusoes,
  bemEstarObservacoes,
  bemEstarQuestionarios,
  bemEstarTemas,
} from "./schema";

export class QuestionarioNaoConfigurado extends Data.TaggedError(
  "QuestionarioNaoConfigurado",
)<{}> {}
export class CheckinConflito extends Data.TaggedError("CheckinConflito")<{}> {}
export class RespostasInvalidas extends Data.TaggedError(
  "RespostasInvalidas",
)<{}> {}

const questionarioDaEmpresa = (
  transacao: TransacaoComContexto,
  { empresaId }: ContextoAutenticado,
) =>
  Effect.gen(function* () {
    const [linha] = yield* transacao.consultas
      .select({ questionario: bemEstarQuestionarios.questionario })
      .from(bemEstarQuestionarios)
      .where(eq(bemEstarQuestionarios.empresaId, empresaId));
    if (linha === undefined) return yield* new QuestionarioNaoConfigurado();
    return linha.questionario;
  });

const momentoPendente = (
  transacao: TransacaoComContexto,
  { empresaId, usuarioId }: ContextoAutenticado,
) =>
  Effect.gen(function* () {
    const meus = yield* transacao.consultas
      .select({
        momento: bemEstarCheckins.momento,
        respondidoEm: bemEstarCheckins.respondidoEm,
      })
      .from(bemEstarCheckins)
      .where(
        and(
          eq(bemEstarCheckins.empresaId, empresaId),
          eq(bemEstarCheckins.usuarioId, usuarioId),
        ),
      );
    const inicial = meus.find(({ momento }) => momento === "inicial");
    if (inicial === undefined)
      return { momento: "inicial", jornadaId: null } satisfies {
        momento: "inicial";
        jornadaId: null;
      };
    if (meus.some(({ momento }) => momento === "final")) return null;
    const [conclusao] = yield* transacao.consultas
      .select({ jornadaId: bemEstarConclusoes.jornadaId })
      .from(bemEstarConclusoes)
      .where(
        and(
          eq(bemEstarConclusoes.empresaId, empresaId),
          eq(bemEstarConclusoes.usuarioId, usuarioId),
          gte(bemEstarConclusoes.concluidaEm, inicial.respondidoEm),
        ),
      );
    if (conclusao === undefined) return null;
    return { momento: "final", jornadaId: conclusao.jornadaId } satisfies {
      momento: "final";
      jornadaId: JornadaId;
    };
  });

export const lerQuestionarioAtivo = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const momento = yield* momentoPendente(transacao, contexto);
        if (momento === null)
          return { estado: "em_dia" } satisfies QuestionarioAtivo;
        const questionario = yield* questionarioDaEmpresa(transacao, contexto);
        return {
          estado: "pendente",
          questionario,
          momento: momento.momento,
        } satisfies QuestionarioAtivo;
      }),
    );
  });

const registrarAuditoria = (
  transacao: TransacaoComContexto,
  { empresaId, usuarioId }: ContextoAutenticado,
  acao: "leitura_sensivel" | "acesso_negado",
  recurso: string,
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    yield* transacao.registrarEvento({
      tipo: "auditoria.registro_solicitado",
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      versao: 1,
      empresa: empresaId,
      ocorridoEm: new Date(agora).toISOString(),
      payload: { usuarioId, acao, recurso },
    });
  });

export const auditarNegacaoBemEstar = (
  contexto: ContextoAutenticado,
  recurso: string,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      registrarAuditoria(transacao, contexto, "acesso_negado", recurso),
    );
  });

export const responderCheckin = (
  contexto: ContextoAutenticado,
  entrada: ResponderCheckin,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const questionario = yield* questionarioDaEmpresa(transacao, contexto);
        if (entrada.questionarioId !== questionario.id)
          return yield* new CheckinConflito();
        const momento = yield* momentoPendente(transacao, contexto);
        if (momento === null || momento.momento !== entrada.momento)
          return yield* new CheckinConflito();
        const resultados = calcularRespostasBemEstar(
          questionario,
          entrada.respostas,
        );
        if (resultados === null) return yield* new RespostasInvalidas();
        const { empresaId, usuarioId } = contexto;
        const agora = yield* Clock.currentTimeMillis;
        const respondidoEm = new Date(agora);
        const id = checkinIdSchema.parse(crypto.randomUUID());
        const [confirmado] = yield* transacao.consultas
          .insert(bemEstarCheckins)
          .values({
            id,
            empresaId,
            usuarioId,
            ...momento,
            respondidoEm,
            ...entrada,
          })
          .onConflictDoNothing({
            target: [
              bemEstarCheckins.empresaId,
              bemEstarCheckins.usuarioId,
              bemEstarCheckins.momento,
            ],
          })
          .returning({ id: bemEstarCheckins.id });
        if (confirmado === undefined) return yield* new CheckinConflito();
        yield* transacao.consultas.insert(bemEstarObservacoes).values({
          id,
          empresaId,
          usuarioId,
          ...momento,
          respondidoEm,
          resultados,
        });
        yield* transacao.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "checkin.respondido",
          versao: 1,
          empresa: empresaId,
          ocorridoEm: respondidoEm.toISOString(),
          payload: {
            checkinId: id,
            usuarioId,
            questionarioId: questionario.id,
            momento: momento.momento,
          },
        });
        yield* transacao.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "sinal.recebido",
          versao: 1,
          empresa: empresaId,
          ocorridoEm: respondidoEm.toISOString(),
          payload: sinalDeCheckinConfirmado(usuarioId, momento),
        });
        return {
          id,
          momento: momento.momento,
          respondidoEm: respondidoEm.toISOString(),
        };
      }),
    );
  });

export const lerMinhaEvolucao = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* registrarAuditoria(
          transacao,
          contexto,
          "leitura_sensivel",
          "bemEstar.minhaEvolucao",
        );
        const { empresaId, usuarioId } = contexto;
        const linhas = yield* transacao.consultas
          .select({
            id: bemEstarObservacoes.id,
            momento: bemEstarObservacoes.momento,
            respondidoEm: bemEstarObservacoes.respondidoEm,
            resultados: bemEstarObservacoes.resultados,
          })
          .from(bemEstarObservacoes)
          .where(
            and(
              eq(bemEstarObservacoes.empresaId, empresaId),
              eq(bemEstarObservacoes.usuarioId, usuarioId),
            ),
          );
        const ponto = (momento: "inicial" | "final") => {
          const linha = linhas.find((item) => item.momento === momento);
          return linha === undefined
            ? null
            : { ...linha, respondidoEm: linha.respondidoEm.toISOString() };
        };
        return {
          inicial: ponto("inicial"),
          final: ponto("final"),
        } satisfies EvolucaoBemEstar;
      }),
    );
  });

export const lerAgregadosBemEstar = (
  contexto: ContextoAutenticado,
  filtro: FiltroAgregadosBemEstar,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const o = bemEstarObservacoes;
        const linhas = yield* transacao.consultas
          .select({ usuarioId: o.usuarioId, resultados: o.resultados })
          .from(o)
          .where(
            and(
              eq(o.empresaId, contexto.empresaId),
              gte(o.respondidoEm, new Date(filtro.inicio)),
              lte(o.respondidoEm, new Date(filtro.fim)),
              filtro.jornadaId === null
                ? undefined
                : eq(o.jornadaId, filtro.jornadaId),
            ),
          )
          .orderBy(asc(o.usuarioId), desc(o.respondidoEm), desc(o.id));
        const porPessoa = new Map<UsuarioId, ResultadoPorPilarBemEstar>();
        for (const { usuarioId, resultados } of linhas) {
          if (!porPessoa.has(usuarioId)) porPessoa.set(usuarioId, resultados);
        }
        const atuais = [...porPessoa.values()];
        const t = bemEstarTemas;
        const pessoas = countDistinct(t.usuarioId);
        const temas = yield* transacao.consultas
          .select({ tema: t.tema, pessoas })
          .from(t)
          .where(
            and(
              eq(t.empresaId, contexto.empresaId),
              gte(t.ocorridoEm, new Date(filtro.inicio)),
              lte(t.ocorridoEm, new Date(filtro.fim)),
              filtro.jornadaId === null
                ? undefined
                : eq(t.jornadaId, filtro.jornadaId),
            ),
          )
          .groupBy(t.tema)
          .having(gte(pessoas, minimoRespondentesBemEstar));

        return {
          pulso:
            atuais.length < minimoRespondentesBemEstar
              ? []
              : pilarSchema.options.map((pilar) => ({
                  pilar,
                  respondentes: atuais.length,
                  media:
                    atuais.reduce(
                      (soma, resultados) => soma + resultados[pilar],
                      0,
                    ) / atuais.length,
                })),
          temas: temas
            .map(({ tema, pessoas }) => ({
              tema: rotuloTemaBemEstar[tema],
              pessoas,
            }))
            .sort(
              (a, b) =>
                b.pessoas - a.pessoas || a.tema.localeCompare(b.tema, "pt-BR"),
            ),
        } satisfies AgregadosBemEstar;
      }),
    );
  });
