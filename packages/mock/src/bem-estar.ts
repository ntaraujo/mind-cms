import {
  checkinIdSchema,
  contrato,
  finalidadeCheckinBemEstar,
  perguntaBemEstarIdSchema,
  questionarioBemEstarIdSchema,
  type CheckinRegistrado,
  type ClienteContrato,
  type ConsentimentoId,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type LerBemEstarLigado,
  type MomentoCheckin,
  type PerguntaBemEstarId,
  type Pilar,
  type QuestionarioBemEstar,
  type UsuarioId,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

const escala = {
  minimo: 1,
  maximo: 5,
  rotuloMinimo: "Discordo totalmente",
  rotuloMaximo: "Concordo totalmente",
};

const perguntas: readonly [Pilar, string][] = [
  ["flow", "Consigo pensar com clareza quando a pressão aumenta."],
  ["flow", "Termino a semana com energia para a vida fora do trabalho."],
  ["flow", "Consigo proteger momentos de foco no meu dia."],
  ["flow", "Quando erro, consigo seguir em frente sem me culpar por dias."],
  ["flow", "Tenho conversas difíceis em vez de adiá-las."],
  ["focus", "Vejo sentido no trabalho que faço."],
  ["focus", "Meu volume de trabalho cabe no tempo que tenho."],
  ["focus", "Sei o que é prioridade nesta semana."],
  ["focus", "Consigo desligar do trabalho no fim do dia."],
  ["focus", "Tenho autonomia para decidir como faço o meu trabalho."],
  ["mastery", "No meu time, é seguro admitir um erro."],
  ["mastery", "Posso discordar da liderança sem medo de represália."],
  ["mastery", "Recebo feedback que me ajuda a melhorar."],
  ["mastery", "As pessoas do time pedem ajuda umas às outras."],
  ["mastery", "Combinados do time são cumpridos sem precisar de cobrança."],
];

/** O questionário ativo, como dado: perguntas, escala e o pilar de cada uma. */
const questionario: QuestionarioBemEstar = {
  id: questionarioBemEstarIdSchema.parse("questionario-bem-estar-2026"),
  titulo: "Como você está agora",
  perguntas: perguntas.map(([pilar, texto], indice) => ({
    id: perguntaBemEstarIdSchema.parse(
      `pergunta-${pilar}-${String(indice + 1).padStart(2, "0")}`,
    ),
    pilar,
    texto,
    escala,
  })),
};

interface CheckinMock {
  readonly empresaId: EmpresaId;
  readonly registro: CheckinRegistrado;
  readonly usuarioId: UsuarioId;
  readonly respostas: ReadonlyMap<PerguntaBemEstarId, number>;
}

/**
 * Bem-estar em memória. O check-in inicial vem no perfil; o final fica
 * pendente quando a pessoa conclui uma trilha depois dele, o que o módulo
 * sabe pelo evento `trilha.concluida`. O consentimento é lido pela rota
 * pública da Privacidade: sem ele concedido para a finalidade, o check-in
 * é recusado.
 */
export const criarMockBemEstar = (
  { autenticada }: Definidores,
  dependencias: {
    readonly saida: SaidaEventos;
    readonly lerBemEstarLigado: LerBemEstarLigado;
    readonly privacidade: Pick<
      ClienteContrato["privacidade"],
      "minhaPrivacidade"
    >;
  },
) => {
  const { saida, privacidade, lerBemEstarLigado } = dependencias;
  let checkins: CheckinMock[] = [];
  /** Pessoas que já concluíram uma trilha após registrar o check-in inicial. */
  const habilitadosParaFinal = new Set<string>();
  const processados = new Set<EventoDominioId>();
  const chave = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    JSON.stringify([empresaId, usuarioId]);
  const checkinsDe = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    checkins.filter(
      (item) => item.empresaId === empresaId && item.usuarioId === usuarioId,
    );

  const consumir = (evento: EventoDominio) => {
    if (processados.has(evento.id)) return;
    if (evento.tipo === "privacidade.exclusao_solicitada") {
      processados.add(evento.id);
      const { usuarioId } = evento.payload;
      checkins = checkins.filter(
        (item) =>
          item.empresaId !== evento.empresa || item.usuarioId !== usuarioId,
      );
      habilitadosParaFinal.delete(chave(evento.empresa, usuarioId));
      return;
    }
    if (evento.tipo !== "trilha.concluida") return;
    processados.add(evento.id);
    const {
      empresa,
      ocorridoEm,
      payload: { usuarioId },
    } = evento;
    const inicial = checkinsDe(empresa, usuarioId).find(
      (item) => item.registro.momento === "inicial",
    );
    if (inicial !== undefined && ocorridoEm >= inicial.registro.respondidoEm) {
      habilitadosParaFinal.add(chave(empresa, usuarioId));
    }
  };
  for (const evento of saida.eventos) consumir(evento);
  saida.ouvir(consumir);

  /** Vigente quando é o registro mais novo da finalidade e foi concedido. */
  const consentimentoVigente = async (consentimentoId: ConsentimentoId) => {
    const { consentimentos } = await privacidade.minhaPrivacidade();
    return consentimentos.some(
      (item) =>
        item.id === consentimentoId &&
        item.finalidade === finalidadeCheckinBemEstar &&
        item.decisao === "concedido",
    );
  };

  const momentoPendente = ({
    empresaId,
    usuarioId,
  }: ContextoAutenticado): MomentoCheckin | null => {
    const meus = checkinsDe(empresaId, usuarioId);
    if (!meus.some((item) => item.registro.momento === "inicial")) {
      return "inicial";
    }
    if (meus.some((item) => item.registro.momento === "final")) return null;
    return habilitadosParaFinal.has(chave(empresaId, usuarioId))
      ? "final"
      : null;
  };

  const rotas = contrato.bemEstar;
  return {
    questionarioAtivo: autenticada(rotas.questionarioAtivo).handler(
      async ({ context }) => {
        const { valor } = await lerBemEstarLigado(context);
        if (!valor) return { estado: "desligado" };
        const momento = momentoPendente(context);
        return momento === null
          ? { estado: "em_dia" }
          : { estado: "pendente", questionario, momento };
      },
    ),
    responderCheckin: autenticada(rotas.responderCheckin).handler(
      async ({ context, input, errors }) => {
        const { valor } = await lerBemEstarLigado(context);
        if (!valor) {
          throw errors.CONFLITO({
            message: "O check-in de bem-estar está desligado na sua empresa",
          });
        }
        if (!(await consentimentoVigente(input.consentimentoId))) {
          throw errors.SEM_PERMISSAO({
            message: "O check-in só é guardado com o seu consentimento",
          });
        }
        if (input.questionarioId !== questionario.id) {
          throw errors.CONFLITO({
            message: "Este questionário não está ativo",
          });
        }
        const momento = momentoPendente(context);
        if (momento === null) {
          throw errors.CONFLITO({
            message: "Não há check-in para responder agora",
          });
        }
        const respostas = new Map<PerguntaBemEstarId, number>();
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
            throw errors.ENTRADA_INVALIDA({
              message: "Resposta fora do questionário ou da escala",
            });
          }
          respostas.set(resposta.perguntaId, resposta.valor);
        }
        if (respostas.size !== questionario.perguntas.length) {
          throw errors.ENTRADA_INVALIDA({
            message: "Responda todas as perguntas do check-in",
          });
        }
        const agora = new Date();
        const registro: CheckinRegistrado = {
          id: checkinIdSchema.parse(crypto.randomUUID()),
          momento,
          respondidoEm: agora.toISOString(),
        };
        checkins.push({
          empresaId: context.empresaId,
          usuarioId: context.usuarioId,
          registro,
          respostas,
        });
        saida.registrar(context.empresaId, agora, {
          tipo: "checkin.respondido",
          payload: {
            checkinId: registro.id,
            usuarioId: context.usuarioId,
            questionarioId: questionario.id,
            momento,
          },
        });
        return registro;
      },
    ),
  };
};
