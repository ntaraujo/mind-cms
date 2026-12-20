import {
  perguntaBemEstarIdSchema,
  questionarioBemEstarIdSchema,
  type QuestionarioBemEstar,
} from "./bem-estar";
import type { Pilar } from "./conteudo";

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
export const questionarioBemEstarDemonstracao: QuestionarioBemEstar = {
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
