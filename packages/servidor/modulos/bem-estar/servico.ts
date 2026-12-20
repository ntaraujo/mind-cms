import {
  agregadosBemEstarSchema,
  checkinIdSchema,
  eventoDominioIdSchema,
  type ConsentimentoId,
  type ContextoTitularNecessario,
  type CheckinRegistrado,
  type ContextoAutenticado,
  type JornadaId,
  type FiltroAgregadosBemEstar,
  type PerguntaBemEstarId,
  type Pilar,
  type QuestionarioAtivo,
  type QuestionarioBemEstar,
  type ResponderCheckin,
} from "@mind/contrato";
import type { ORPCError } from "@orpc/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";

import {
  ServicoBanco,
  type ErroBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import {
  bemEstarCheckins,
  bemEstarConclusoes,
  bemEstarQuestionarios,
  bemEstarResultados,
} from "./schema";

export class QuestionarioNaoConfigurado extends Data.TaggedError(
  "QuestionarioNaoConfigurado",
)<{}> {}
export class CheckinConflito extends Data.TaggedError("CheckinConflito")<{}> {}
export class RespostasInvalidas extends Data.TaggedError(
  "RespostasInvalidas",
)<{}> {}
export class ConsentimentoNaoConcedido extends Data.TaggedError(
  "ConsentimentoNaoConcedido",
)<{}> {}
export class TitularBemEstarNecessario extends Data.TaggedError(
  "TitularBemEstarNecessario",
)<{}> {}
export class AgregadosInvalidos extends Data.TaggedError("AgregadosInvalidos")<{
  readonly causa: Extract<
    ReturnType<typeof agregadosBemEstarSchema.safeParse>,
    { success: false }
  >["error"];
}> {}
export class AgregadosNaoRetornados extends Data.TaggedError(
  "AgregadosNaoRetornados",
)<{}> {}

export type VerificarConsentimentoCheckin = (
  tx: TransacaoComContexto,
  consentimentoId: ConsentimentoId,
) => Effect.Effect<
  boolean,
  ErroBanco | ContextoTitularNecessario | InstanceType<typeof ORPCError>
>;

const questionarioDaEmpresa = (
  tx: TransacaoComContexto,
  contexto: Pick<ContextoAutenticado, "empresaId">,
) =>
  Effect.gen(function* () {
    const [linha] = yield* tx.consultas
      .select({ questionario: bemEstarQuestionarios.questionario })
      .from(bemEstarQuestionarios)
      .where(eq(bemEstarQuestionarios.empresaId, contexto.empresaId));
    if (linha === undefined) return yield* new QuestionarioNaoConfigurado();
    return linha.questionario;
  });

const momentoPendente = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
) =>
  Effect.gen(function* () {
    const meus = yield* tx.consultas
      .select({
        momento: bemEstarCheckins.momento,
        respondidoEm: bemEstarCheckins.respondidoEm,
      })
      .from(bemEstarCheckins)
      .where(
        and(
          eq(bemEstarCheckins.empresaId, contexto.empresaId),
          eq(bemEstarCheckins.usuarioId, contexto.usuarioId),
        ),
      );
    const inicial = meus.find((item) => item.momento === "inicial");
    if (inicial === undefined)
      return { momento: "inicial", jornadaId: null } satisfies {
        momento: "inicial";
        jornadaId: null;
      };
    if (meus.some((item) => item.momento === "final")) return null;
    const [conclusao] = yield* tx.consultas
      .select({ jornadaId: bemEstarConclusoes.jornadaId })
      .from(bemEstarConclusoes)
      .where(
        and(
          eq(bemEstarConclusoes.empresaId, contexto.empresaId),
          eq(bemEstarConclusoes.usuarioId, contexto.usuarioId),
          gte(bemEstarConclusoes.concluidaEm, inicial.respondidoEm),
        ),
      )
      .orderBy(
        desc(bemEstarConclusoes.concluidaEm),
        desc(bemEstarConclusoes.eventoId),
      )
      .limit(1);
    if (conclusao === undefined) return null;
    return { momento: "final", jornadaId: conclusao.jornadaId } satisfies {
      momento: "final";
      jornadaId: JornadaId;
    };
  });

const calcularResultados = (
  questionario: QuestionarioBemEstar,
  respostas: ResponderCheckin["respostas"],
) => {
  const usadas = new Set<PerguntaBemEstarId>();
  const totais: Record<Pilar, { soma: number; quantidade: number }> = {
    flow: { soma: 0, quantidade: 0 },
    focus: { soma: 0, quantidade: 0 },
    mastery: { soma: 0, quantidade: 0 },
  };
  for (const resposta of respostas) {
    const pergunta = questionario.perguntas.find(
      (item) => item.id === resposta.perguntaId,
    );
    if (
      pergunta === undefined ||
      usadas.has(resposta.perguntaId) ||
      resposta.valor < pergunta.escala.minimo ||
      resposta.valor > pergunta.escala.maximo
    )
      return null;
    usadas.add(resposta.perguntaId);
    totais[pergunta.pilar].soma += resposta.valor;
    totais[pergunta.pilar].quantidade += 1;
  }
  if (
    usadas.size !== questionario.perguntas.length ||
    Object.values(totais).some((total) => total.quantidade === 0)
  )
    return null;
  const media = (total: { soma: number; quantidade: number }) =>
    total.soma / total.quantidade;
  return {
    flow: media(totais.flow),
    focus: media(totais.focus),
    mastery: media(totais.mastery),
  };
};

export const gravarCheckinDaCarga = (
  tx: TransacaoComContexto,
  registro: CheckinRegistrado,
  jornadaId: JornadaId | null,
  resposta: ResponderCheckin,
  verificarConsentimento: VerificarConsentimentoCheckin,
) =>
  Effect.gen(function* () {
    const contexto = tx.contexto;
    if ("escopo" in contexto || contexto.usuarioId === null)
      return yield* new TitularBemEstarNecessario();
    if (!(yield* verificarConsentimento(tx, resposta.consentimentoId)))
      return yield* new ConsentimentoNaoConcedido();
    const questionario = yield* questionarioDaEmpresa(tx, contexto);
    if (questionario.id !== resposta.questionarioId)
      return yield* new CheckinConflito();
    const resultados = calcularResultados(questionario, resposta.respostas);
    if (resultados === null) return yield* new RespostasInvalidas();
    yield* tx.consultas.insert(bemEstarCheckins).values({
      id: registro.id,
      empresaId: contexto.empresaId,
      usuarioId: contexto.usuarioId,
      momento: registro.momento,
      jornadaId,
      questionarioId: resposta.questionarioId,
      consentimentoId: resposta.consentimentoId,
      respondidoEm: new Date(registro.respondidoEm),
      respostas: resposta.respostas,
    });
    yield* tx.consultas.insert(bemEstarResultados).values({
      checkinId: registro.id,
      empresaId: contexto.empresaId,
      usuarioId: contexto.usuarioId,
      ...resultados,
    });
  });

export const lerQuestionarioAtivo = (contexto: ContextoAutenticado) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        const momento = yield* momentoPendente(tx, contexto);
        if (momento === null)
          return { estado: "em_dia" } satisfies QuestionarioAtivo;
        const questionario = yield* questionarioDaEmpresa(tx, contexto);
        return {
          estado: "pendente",
          questionario,
          momento: momento.momento,
        } satisfies QuestionarioAtivo;
      }),
    );
  });

export const registrarAuditoriaBemEstar = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  acao: "leitura_sensivel" | "acesso_negado",
  recurso: string,
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    yield* tx.registrarEvento({
      tipo: "auditoria.registro_solicitado",
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      versao: 1,
      empresa: contexto.empresaId,
      ocorridoEm: new Date(agora).toISOString(),
      payload: { usuarioId: contexto.usuarioId, acao, recurso },
    });
  });

export const auditarNegacaoBemEstar = (
  contexto: ContextoAutenticado,
  recurso: string,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (tx) =>
      registrarAuditoriaBemEstar(tx, contexto, "acesso_negado", recurso),
    );
  });

export const auditarLeituraBemEstar = (
  contexto: ContextoAutenticado,
  recurso: string,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (tx) =>
      registrarAuditoriaBemEstar(tx, contexto, "leitura_sensivel", recurso),
    );
  });

export const lerAgregadosBemEstar = (
  contexto: ContextoAutenticado,
  filtro: FiltroAgregadosBemEstar,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        yield* registrarAuditoriaBemEstar(
          tx,
          contexto,
          "leitura_sensivel",
          "bemEstar.agregados",
        );
        const resultadoBanco = yield* tx.consultas.execute(
          sql`select public.bem_estar_ler_agregados(${filtro.inicio}::timestamptz, ${filtro.fim}::timestamptz, ${filtro.jornadaId}::text) as dados`,
        );
        const [linha] = resultadoBanco.rows;
        if (linha === undefined) return yield* new AgregadosNaoRetornados();
        const resultado = agregadosBemEstarSchema.safeParse(linha["dados"]);
        if (!resultado.success)
          return yield* new AgregadosInvalidos({ causa: resultado.error });
        return resultado.data;
      }),
    );
  });

export const responderCheckin = (
  contexto: ContextoAutenticado,
  entrada: ResponderCheckin,
  verificarConsentimento: VerificarConsentimentoCheckin,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        if (!(yield* verificarConsentimento(tx, entrada.consentimentoId)))
          return yield* new ConsentimentoNaoConcedido();
        const questionario = yield* questionarioDaEmpresa(tx, contexto);
        if (entrada.questionarioId !== questionario.id)
          return yield* new CheckinConflito();
        const momento = yield* momentoPendente(tx, contexto);
        if (momento === null) return yield* new CheckinConflito();
        const resultados = calcularResultados(questionario, entrada.respostas);
        if (resultados === null) return yield* new RespostasInvalidas();
        const agora = yield* Clock.currentTimeMillis;
        const respondidoEm = new Date(agora);
        const id = checkinIdSchema.parse(crypto.randomUUID());
        const [inserido] = yield* tx.consultas
          .insert(bemEstarCheckins)
          .values({
            id,
            empresaId: contexto.empresaId,
            usuarioId: contexto.usuarioId,
            ...momento,
            ...entrada,
            respondidoEm,
          })
          .onConflictDoNothing({
            target: [
              bemEstarCheckins.empresaId,
              bemEstarCheckins.usuarioId,
              bemEstarCheckins.momento,
            ],
          })
          .returning({ id: bemEstarCheckins.id });
        if (inserido === undefined) return yield* new CheckinConflito();
        yield* tx.consultas.insert(bemEstarResultados).values({
          checkinId: id,
          empresaId: contexto.empresaId,
          usuarioId: contexto.usuarioId,
          ...resultados,
        });
        yield* tx.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "checkin.respondido",
          versao: 1,
          empresa: contexto.empresaId,
          ocorridoEm: respondidoEm.toISOString(),
          payload: {
            checkinId: id,
            usuarioId: contexto.usuarioId,
            questionarioId: questionario.id,
            momento: momento.momento,
          },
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
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        yield* registrarAuditoriaBemEstar(
          tx,
          contexto,
          "leitura_sensivel",
          "bemEstar.minhaEvolucao",
        );
        const linhas = yield* tx.consultas
          .select({
            id: bemEstarCheckins.id,
            momento: bemEstarCheckins.momento,
            respondidoEm: bemEstarCheckins.respondidoEm,
            resultados: {
              flow: bemEstarResultados.flow,
              focus: bemEstarResultados.focus,
              mastery: bemEstarResultados.mastery,
            },
          })
          .from(bemEstarCheckins)
          .innerJoin(
            bemEstarResultados,
            and(
              eq(bemEstarResultados.empresaId, bemEstarCheckins.empresaId),
              eq(bemEstarResultados.usuarioId, bemEstarCheckins.usuarioId),
              eq(bemEstarResultados.checkinId, bemEstarCheckins.id),
            ),
          )
          .where(
            and(
              eq(bemEstarCheckins.empresaId, contexto.empresaId),
              eq(bemEstarCheckins.usuarioId, contexto.usuarioId),
            ),
          );
        const ponto = (momento: "inicial" | "final") => {
          const linha = linhas.find((item) => item.momento === momento);
          return linha === undefined
            ? null
            : { ...linha, respondidoEm: linha.respondidoEm.toISOString() };
        };
        return { inicial: ponto("inicial"), final: ponto("final") };
      }),
    );
  });
