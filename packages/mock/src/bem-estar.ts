import {
  checkinIdSchema,
  contrato,
  finalidadeCheckinBemEstar,
  perguntaBemEstarIdSchema,
  questionarioBemEstarIdSchema,
  type CheckinRegistrado,
  type ContextoAutenticado,
  type EmpresaId,
  type MomentoCheckin,
  type Pilar,
  type QuestionarioBemEstar,
  type UsuarioId,
} from "@mind/contrato";

import type { Definidores } from "./contexto";
import { consentimentoVigente, type RegistrosPrivacidade } from "./privacidade";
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

/** Bem-estar ligado ou desligado por empresa, como a Configuração resolveria. */
const ligadoPorEmpresa: ReadonlyMap<string, boolean> = new Map([
  ["empresa-lumen", true],
  ["empresa-ponte", true],
]);

interface CheckinMock {
  readonly empresaId: EmpresaId;
  readonly registro: CheckinRegistrado;
  readonly usuarioId: UsuarioId;
  readonly respostas: ReadonlyMap<string, number>;
}

/**
 * Bem-estar em memória. O check-in inicial vem no perfil; o final fica
 * pendente quando a pessoa conclui uma trilha depois dele. Sem
 * consentimento concedido para a finalidade, o check-in é recusado.
 */
export const criarMockBemEstar = (
  { autenticada }: Definidores,
  saida: SaidaEventos,
  privacidade: RegistrosPrivacidade,
) => {
  const checkins: CheckinMock[] = [];

  const ligado = (empresaId: EmpresaId) => {
    const valor = ligadoPorEmpresa.get(empresaId);
    if (valor === undefined) {
      throw new Error(`Empresa ${empresaId} sem configuração de bem-estar`);
    }
    return valor;
  };

  const momentoPendente = (
    contexto: ContextoAutenticado,
  ): MomentoCheckin | null => {
    const meus = checkins.filter(
      (item) =>
        item.empresaId === contexto.empresaId &&
        item.usuarioId === contexto.usuarioId,
    );
    const inicial = meus.find((item) => item.registro.momento === "inicial");
    if (inicial === undefined) return "inicial";
    if (meus.some((item) => item.registro.momento === "final")) return null;
    const concluiuTrilhaDepois = saida.eventos.some(
      (evento) =>
        evento.tipo === "trilha.concluida" &&
        evento.empresa === contexto.empresaId &&
        evento.payload.usuarioId === contexto.usuarioId &&
        evento.ocorridoEm > inicial.registro.respondidoEm,
    );
    return concluiuTrilhaDepois ? "final" : null;
  };

  const rotas = contrato.bemEstar;
  return {
    questionarioAtivo: autenticada(rotas.questionarioAtivo).handler(
      ({ context }) => {
        if (!ligado(context.empresaId)) return { estado: "desligado" };
        const momento = momentoPendente(context);
        return momento === null
          ? { estado: "em_dia" }
          : { estado: "pendente", questionario, momento };
      },
    ),
    responderCheckin: autenticada(rotas.responderCheckin).handler(
      ({ context, input, errors }) => {
        if (!ligado(context.empresaId)) {
          throw errors.CONFLITO({
            message: "O check-in de bem-estar está desligado na sua empresa",
          });
        }
        if (
          !consentimentoVigente(
            privacidade,
            context,
            input.consentimentoId,
            finalidadeCheckinBemEstar,
          )
        ) {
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
        const respostas = new Map<string, number>();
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
