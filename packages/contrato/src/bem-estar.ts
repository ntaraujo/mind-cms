import { z } from "zod";

import { pilarSchema } from "./conteudo";
import { consentimentoIdSchema, jornadaIdSchema, usuarioIdSchema } from "./ids";
import { finalidadeConsentimentoSchema } from "./privacidade";
import { rotaAutenticada } from "./rota";

export const questionarioBemEstarIdSchema = z
  .string()
  .min(1)
  .brand<"QuestionarioBemEstarId">();
export type QuestionarioBemEstarId = z.infer<
  typeof questionarioBemEstarIdSchema
>;

export const perguntaBemEstarIdSchema = z
  .string()
  .min(1)
  .brand<"PerguntaBemEstarId">();
export type PerguntaBemEstarId = z.infer<typeof perguntaBemEstarIdSchema>;

export const checkinIdSchema = z.string().min(1).brand<"CheckinId">();
export type CheckinId = z.infer<typeof checkinIdSchema>;

/**
 * A finalidade com que a Privacidade registra o consentimento do check-in.
 * O check-in só é aceito com um consentimento concedido para ela.
 */
export const finalidadeCheckinBemEstar =
  finalidadeConsentimentoSchema.parse("checkin_bem_estar");

/** Antes da primeira trilha ou ao concluir uma, para comparar. */
export const momentoCheckinSchema = z.enum(["inicial", "final"]);
export type MomentoCheckin = z.infer<typeof momentoCheckinSchema>;

const escalaSchema = z
  .strictObject({
    minimo: z.int(),
    maximo: z.int(),
    rotuloMinimo: z.string().min(1),
    rotuloMaximo: z.string().min(1),
  })
  .refine(({ minimo, maximo }) => maximo > minimo, {
    message: "A escala precisa ir do menor para o maior valor",
    path: ["maximo"],
  });

/** As perguntas são dado: texto, escala e o pilar que cada uma mede. */
export const perguntaBemEstarSchema = z.strictObject({
  id: perguntaBemEstarIdSchema,
  texto: z.string().min(1),
  pilar: pilarSchema,
  escala: escalaSchema,
});
export type PerguntaBemEstar = z.infer<typeof perguntaBemEstarSchema>;

export const questionarioBemEstarSchema = z.strictObject({
  id: questionarioBemEstarIdSchema,
  titulo: z.string().min(1),
  perguntas: z.array(perguntaBemEstarSchema).min(1).readonly(),
});
export type QuestionarioBemEstar = z.infer<typeof questionarioBemEstarSchema>;

/**
 * O módulo pode estar desligado pela configuração da empresa; ligado, ou
 * há um check-in para responder agora, ou o aluno está em dia.
 */
export const questionarioAtivoSchema = z.discriminatedUnion("estado", [
  z.strictObject({ estado: z.literal("desligado") }),
  z.strictObject({ estado: z.literal("em_dia") }),
  z.strictObject({
    estado: z.literal("pendente"),
    questionario: questionarioBemEstarSchema,
    momento: momentoCheckinSchema,
  }),
]);
export type QuestionarioAtivo = z.infer<typeof questionarioAtivoSchema>;

export const responderCheckinSchema = z.strictObject({
  questionarioId: questionarioBemEstarIdSchema,
  consentimentoId: consentimentoIdSchema,
  respostas: z
    .array(
      z.strictObject({
        perguntaId: perguntaBemEstarIdSchema,
        valor: z.int(),
      }),
    )
    .min(1)
    .readonly(),
});
export type ResponderCheckin = z.infer<typeof responderCheckinSchema>;

export const checkinRegistradoSchema = z.strictObject({
  id: checkinIdSchema,
  momento: momentoCheckinSchema,
  respondidoEm: z.iso.datetime(),
});
export type CheckinRegistrado = z.infer<typeof checkinRegistradoSchema>;

/** O evento não leva as respostas, só que houve um check-in. */
export const checkinRespondidoPayloadSchema = z.strictObject({
  checkinId: checkinIdSchema,
  usuarioId: usuarioIdSchema,
  questionarioId: questionarioBemEstarIdSchema,
  momento: momentoCheckinSchema,
});
export type CheckinRespondidoPayload = z.infer<
  typeof checkinRespondidoPayloadSchema
>;

export const minimoRespondentesBemEstar = 5;

export const filtroAgregadosBemEstarSchema = z.strictObject({
  inicio: z.iso.datetime(),
  fim: z.iso.datetime(),
  jornadaId: jornadaIdSchema.nullable(),
});
export type FiltroAgregadosBemEstar = z.infer<
  typeof filtroAgregadosBemEstarSchema
>;

export const agregadosBemEstarSchema = z.strictObject({
  pulso: z
    .array(
      z.strictObject({
        pilar: pilarSchema,
        media: z.number().nullable(),
        respondentes: z.int().nonnegative(),
        /** A escala das perguntas do pilar, para a média ter referência. */
        escala: z.strictObject({ minimo: z.int(), maximo: z.int() }),
      }),
    )
    .readonly(),
  temas: z
    .array(
      z.strictObject({
        tema: z.string().min(1),
        pessoas: z.int().min(minimoRespondentesBemEstar),
      }),
    )
    .readonly(),
});
export type AgregadosBemEstar = z.infer<typeof agregadosBemEstarSchema>;

export const resultadoPorPilarBemEstarSchema = z.strictObject({
  flow: z.number(),
  focus: z.number(),
  mastery: z.number(),
});
export type ResultadoPorPilarBemEstar = z.infer<
  typeof resultadoPorPilarBemEstarSchema
>;

const pontoEvolucaoBemEstarSchema = checkinRegistradoSchema.extend({
  resultados: resultadoPorPilarBemEstarSchema,
});
export const evolucaoBemEstarSchema = z.strictObject({
  inicial: pontoEvolucaoBemEstarSchema.nullable(),
  final: pontoEvolucaoBemEstarSchema.nullable(),
});

const erroBloqueioBemEstar = {
  BLOQUEIO_BEM_ESTAR_INDISPONIVEL: {
    status: 503,
    message: "Bloqueio de dados de bem-estar indisponível",
  },
} as const;

export const bemEstarContrato = {
  agregados: rotaAutenticada(
    { recurso: "bemEstar.agregados", negativa: "dominio", leitura: "dominio" },
    (base) =>
      base
        .input(filtroAgregadosBemEstarSchema)
        .output(agregadosBemEstarSchema)
        .errors(erroBloqueioBemEstar),
  ),
  minhaEvolucao: rotaAutenticada(
    {
      recurso: "bemEstar.minhaEvolucao",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.output(evolucaoBemEstarSchema).errors(erroBloqueioBemEstar),
  ),
  questionarioAtivo: rotaAutenticada(
    {
      recurso: "bemEstar.questionarioAtivo",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.output(questionarioAtivoSchema).errors(erroBloqueioBemEstar),
  ),
  responderCheckin: rotaAutenticada(
    {
      recurso: "bemEstar.responderCheckin",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(responderCheckinSchema)
        .output(checkinRegistradoSchema)
        .errors(erroBloqueioBemEstar),
  ),
};
