import {
  checkinIdSchema,
  contrato,
  type CheckinRegistrado,
  type ConsentimentoId,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type JornadaId,
  type LerBemEstarLigado,
  type PerguntaBemEstarId,
  type Pilar,
  type QuestionarioBemEstar,
  type ResultadoPorPilarBemEstar,
  type UsuarioId,
} from "@mind/contrato";
import type { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import {
  agregarBemEstarMock,
  semearAgregadosBemEstarMock,
} from "./bem-estar-agregados";
import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

export interface CheckinMock {
  readonly empresaId: EmpresaId;
  readonly registro: CheckinRegistrado;
  readonly usuarioId: UsuarioId;
  readonly respostas: ReadonlyMap<PerguntaBemEstarId, number>;
  readonly resultados: ResultadoPorPilarBemEstar;
}

/**
 * Bem-estar em memória. O check-in inicial fica pendente até a pessoa
 * responder; o final fica pendente quando ela conclui uma trilha depois
 * dele, o que o módulo
 * sabe pelo evento `trilha.concluida`. O consentimento é lido pela rota
 * pública da Privacidade: sem ele concedido para a finalidade, o check-in
 * é recusado.
 */
export const criarMockBemEstar = (
  { autenticada }: Definidores,
  dependencias: {
    readonly questionario: QuestionarioBemEstar;
    readonly saida: SaidaEventos;
    readonly lerBemEstarLigado: LerBemEstarLigado;
    readonly executarCheckin: (
      contexto: ContextoAutenticado,
      consentimentoId: ConsentimentoId,
      confirmar: (
        capacidade: object,
      ) => Effect.Effect<CheckinRegistrado, ORPCError<string, unknown>>,
    ) => Effect.Effect<
      | { readonly estado: "sem_consentimento" }
      | {
          readonly estado: "confirmado";
          readonly resultado: CheckinRegistrado;
        },
      unknown
    >;
    readonly autenticarTitular: (
      capacidade: object,
    ) => Pick<ContextoAutenticado, "empresaId" | "usuarioId"> | null;
    readonly consumirTitular: (capacidade: object) => boolean;
  },
) => {
  const {
    saida,
    executarCheckin,
    autenticarTitular,
    consumirTitular,
    lerBemEstarLigado,
    questionario,
  } = dependencias;
  const semeados = semearAgregadosBemEstarMock(new Date());
  let checkins: CheckinMock[] = [];
  let observacoes = semeados.observacoes;
  let temas = semeados.temas;
  const conclusoes = new Map<
    string,
    { jornadaId: JornadaId; ocorridoEm: string; eventoId: EventoDominioId }
  >();
  const processados = new Set<EventoDominioId>();
  const chave = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    JSON.stringify([empresaId, usuarioId]);
  const checkinsDe = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    checkins.filter(
      (item) => item.empresaId === empresaId && item.usuarioId === usuarioId,
    );

  const consumir = (evento: EventoDominio): undefined => {
    if (processados.has(evento.id)) return;
    if (
      evento.tipo === "privacidade.exclusao_solicitada" ||
      evento.tipo === "usuario.removido"
    ) {
      processados.add(evento.id);
      const { usuarioId } = evento.payload;
      checkins = checkins.filter(
        (item) =>
          item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
      );
      observacoes = observacoes.filter(
        (item) =>
          item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
      );
      temas = temas.filter(
        (item) =>
          item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
      );
      conclusoes.delete(chave(evento.empresa, usuarioId));
      return;
    }
    if (evento.tipo !== "trilha.concluida") return;
    processados.add(evento.id);
    const {
      empresa,
      ocorridoEm,
      payload: { usuarioId, jornadaId },
    } = evento;
    const pessoa = chave(empresa, usuarioId);
    const anterior = conclusoes.get(pessoa);
    if (
      anterior === undefined ||
      anterior.ocorridoEm < ocorridoEm ||
      (anterior.ocorridoEm === ocorridoEm && anterior.eventoId < evento.id)
    ) {
      conclusoes.set(pessoa, { jornadaId, ocorridoEm, eventoId: evento.id });
    }
  };
  const momentoPendente = ({
    empresaId,
    usuarioId,
  }: ContextoAutenticado):
    | { momento: "inicial"; jornadaId: null }
    | { momento: "final"; jornadaId: JornadaId }
    | null => {
    const meus = checkinsDe(empresaId, usuarioId);
    if (!meus.some((item) => item.registro.momento === "inicial")) {
      return { momento: "inicial", jornadaId: null };
    }
    if (meus.some((item) => item.registro.momento === "final")) return null;
    const conclusao = conclusoes.get(chave(empresaId, usuarioId));
    const inicial = meus.find((item) => item.registro.momento === "inicial");
    return conclusao === undefined ||
      inicial === undefined ||
      conclusao.ocorridoEm < inicial.registro.respondidoEm
      ? null
      : { momento: "final", jornadaId: conclusao.jornadaId };
  };

  const rotas = contrato.bemEstar;
  const auditar = (
    contexto: ContextoAutenticado,
    acao: "leitura_sensivel" | "acesso_negado",
    recurso: keyof typeof rotas,
  ) =>
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao,
        recurso: `bemEstar.${recurso}`,
      },
    });
  const router = {
    minhaEvolucao: autenticada(rotas.minhaEvolucao).handler(
      ({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const { valor } = yield* lerBemEstarLigado(context);
            if (!valor) {
              return yield* Effect.fail(
                errors.CONFLITO({
                  message:
                    "O check-in de bem-estar está desligado na sua empresa",
                }),
              );
            }
            auditar(context, "leitura_sensivel", "minhaEvolucao");
            const meus = checkinsDe(context.empresaId, context.usuarioId);
            const ponto = (momento: "inicial" | "final") => {
              const checkin = meus.find(
                (item) => item.registro.momento === momento,
              );
              if (checkin === undefined) return null;
              const { id, respondidoEm } = checkin.registro;
              const { flow, focus, mastery } = checkin.resultados;
              return {
                id,
                momento,
                respondidoEm,
                resultados: { flow, focus, mastery },
              };
            };
            return { inicial: ponto("inicial"), final: ponto("final") };
          }),
        ),
    ),
    agregados: autenticada(rotas.agregados).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("admin")) {
              auditar(context, "acesso_negado", "agregados");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            if (Date.parse(input.inicio) > Date.parse(input.fim)) {
              return yield* Effect.fail(
                errors.ENTRADA_INVALIDA({
                  message: "O início do período não pode ser depois do fim",
                }),
              );
            }
            const { valor } = yield* lerBemEstarLigado(context);
            auditar(context, "leitura_sensivel", "agregados");
            if (!valor)
              return agregarBemEstarMock(
                context.empresaId,
                input,
                [],
                [],
                questionario,
              );
            return agregarBemEstarMock(
              context.empresaId,
              input,
              observacoes,
              temas,
              questionario,
            );
          }),
        ),
    ),
    questionarioAtivo: autenticada(rotas.questionarioAtivo).handler(
      ({ context }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const { valor } = yield* lerBemEstarLigado(context);
            if (!valor) return { estado: "desligado" } as const;
            const pendente = momentoPendente(context);
            return pendente === null
              ? ({ estado: "em_dia" } as const)
              : ({
                  estado: "pendente",
                  questionario: {
                    id: questionario.id,
                    titulo: questionario.titulo,
                    perguntas: questionario.perguntas.map((pergunta) => ({
                      id: pergunta.id,
                      texto: pergunta.texto,
                      pilar: pergunta.pilar,
                      escala: {
                        minimo: pergunta.escala.minimo,
                        maximo: pergunta.escala.maximo,
                        rotuloMinimo: pergunta.escala.rotuloMinimo,
                        rotuloMaximo: pergunta.escala.rotuloMaximo,
                      },
                    })),
                  },
                  momento: pendente.momento,
                } as const);
          }),
        ),
    ),
    responderCheckin: autenticada(rotas.responderCheckin).handler(
      ({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const { valor } = yield* lerBemEstarLigado(context);
            if (!valor) {
              return yield* Effect.fail(
                errors.CONFLITO({
                  message:
                    "O check-in de bem-estar está desligado na sua empresa",
                }),
              );
            }
            // A coordenação do titular: a falha sobe com a causa.
            const resultado = yield* executarCheckin(
              context,
              input.consentimentoId,
              (capacidade) =>
                Effect.gen(function* () {
                  if (input.questionarioId !== questionario.id) {
                    return yield* Effect.fail(
                      errors.CONFLITO({
                        message: "Este questionário não está ativo",
                      }),
                    );
                  }
                  const pendente = momentoPendente(context);
                  if (pendente === null) {
                    return yield* Effect.fail(
                      errors.CONFLITO({
                        message: "Não há check-in para responder agora",
                      }),
                    );
                  }
                  const respostas = new Map<PerguntaBemEstarId, number>();
                  const totais: Record<
                    Pilar,
                    { soma: number; quantidade: number }
                  > = {
                    flow: { soma: 0, quantidade: 0 },
                    focus: { soma: 0, quantidade: 0 },
                    mastery: { soma: 0, quantidade: 0 },
                  };
                  for (const resposta of input.respostas) {
                    const pergunta = questionario.perguntas.find(
                      (item) => item.id === resposta.perguntaId,
                    );
                    if (
                      pergunta === undefined ||
                      respostas.has(resposta.perguntaId) ||
                      resposta.valor < pergunta.escala.minimo ||
                      resposta.valor > pergunta.escala.maximo
                    ) {
                      return yield* Effect.fail(
                        errors.ENTRADA_INVALIDA({
                          message: "Resposta fora do questionário ou da escala",
                        }),
                      );
                    }
                    respostas.set(resposta.perguntaId, resposta.valor);
                    const pilar = totais[pergunta.pilar];
                    pilar.soma += resposta.valor;
                    pilar.quantidade += 1;
                  }
                  if (respostas.size !== questionario.perguntas.length) {
                    return yield* Effect.fail(
                      errors.ENTRADA_INVALIDA({
                        message: "Responda todas as perguntas do check-in",
                      }),
                    );
                  }
                  const { empresaId, usuarioId } = context;
                  const { momento, jornadaId } = pendente;
                  const media = ({
                    soma,
                    quantidade,
                  }: (typeof totais)[Pilar]) => soma / quantidade;
                  const agora = new Date();
                  const registro: CheckinRegistrado = {
                    id: checkinIdSchema.parse(crypto.randomUUID()),
                    momento,
                    respondidoEm: agora.toISOString(),
                  };
                  const observacao = {
                    empresaId,
                    usuarioId,
                    jornadaId,
                    em: registro.respondidoEm,
                    resultadoPorPilar: {
                      flow: media(totais.flow),
                      focus: media(totais.focus),
                      mastery: media(totais.mastery),
                    },
                  };
                  const checkin = {
                    empresaId: context.empresaId,
                    usuarioId: context.usuarioId,
                    registro,
                    respostas,
                    resultados: {
                      flow: media(totais.flow),
                      focus: media(totais.focus),
                      mastery: media(totais.mastery),
                    },
                  };
                  const titular = autenticarTitular(capacidade);
                  if (
                    titular === null ||
                    titular.empresaId !== empresaId ||
                    titular.usuarioId !== usuarioId ||
                    !consumirTitular(capacidade)
                  )
                    return yield* Effect.fail(errors.NAO_AUTENTICADO());
                  const proximosCheckins = [...checkins, checkin];
                  const proximasObservacoes = [...observacoes, observacao];
                  saida.registrarComFato(
                    empresaId,
                    agora,
                    {
                      tipo: "checkin.respondido",
                      payload: {
                        checkinId: registro.id,
                        usuarioId: context.usuarioId,
                        questionarioId: questionario.id,
                        momento,
                      },
                    },
                    () => {
                      checkins = proximosCheckins;
                      observacoes = proximasObservacoes;
                    },
                  );
                  return registro;
                }),
            );
            if (resultado.estado === "sem_consentimento") {
              auditar(context, "acesso_negado", "responderCheckin");
              return yield* Effect.fail(
                errors.SEM_PERMISSAO({
                  message: "O check-in só é guardado com o seu consentimento",
                }),
              );
            }
            const { id, momento, respondidoEm } = resultado.resultado;
            return { id, momento, respondidoEm };
          }),
        ),
    ),
  };
  return { router, consumir };
};
