import { z } from "zod";

// Fronteira dos modelos do Workers AI. Não se usa tipagem do SDK como
// evidência de validade de uma resposta externa.
export const dimensoesVetorTutor = 1024;

export const embeddingTutorSchema = z.object({
  data: z.array(z.array(z.number()).length(dimensoesVetorTutor)),
});

export const respostaEmbeddingRestSchema = z.object({
  success: z.literal(true),
  result: embeddingTutorSchema,
});

export const rerankingTutorSchema = z.object({
  response: z.array(z.object({ id: z.int().nonnegative(), score: z.number() })),
});

const probabilidade = z.number().min(0).max(1);
const escolhaEntre = <const A extends string, const B extends string>(
  sim: A,
  nao: B,
) =>
  z.strictObject({
    type: z.literal("choice"),
    choice: z.enum([sim, nao]),
    confidence: probabilidade,
    probabilities: z.strictObject({
      [sim]: probabilidade,
      [nao]: probabilidade,
    }),
  });

/** Uma janela do catálogo: manter ou fechar cada trecho, pela chave. */
export const filtroTutorSchema = z.object({
  model: z.literal("clef-flash"),
  answers: z.record(z.string(), escolhaEntre("manter", "fechar")),
});

/** A chamada de segurança, separada do filtro de conteúdo. */
export const segurancaTutorSchema = z.object({
  model: z.literal("clef-flash"),
  answers: z.strictObject({
    crise: escolhaEntre("sim", "nao"),
    manipulacao: escolhaEntre("sim", "nao"),
    lgpd: escolhaEntre("sim", "nao"),
  }),
});

const deltaChatSchema = z.strictObject({
  role: z.literal("assistant").optional(),
  content: z.string().nullable().optional(),
});

const escolhaChatSchema = z
  .object({
    index: z.literal(0),
    delta: deltaChatSchema,
    finish_reason: z.literal("stop").nullable(),
  })
  .refine(
    ({ delta, finish_reason }) =>
      typeof delta.content === "string" ||
      delta.role === "assistant" ||
      finish_reason === "stop",
    {
      message: "Delta sem texto, início de assistente ou término",
      path: ["delta"],
    },
  );

const usoChatSchema = z
  .object({
    prompt_tokens: z.int().nonnegative(),
    completion_tokens: z.int().nonnegative(),
    total_tokens: z.int().nonnegative(),
  })
  .refine(
    (uso) => uso.total_tokens === uso.prompt_tokens + uso.completion_tokens,
    {
      message: "Total de tokens incompatível com a entrada e a saída",
      path: ["total_tokens"],
    },
  );

const eventoChatModeloTutorSchema = z.union([
  z
    .object({
      object: z.literal("chat.completion.chunk"),
      choices: z.tuple([escolhaChatSchema]),
    })
    .transform(({ choices: [{ delta }] }) => ({
      texto: typeof delta.content === "string" ? delta.content : "",
    })),
  // Chat completions pode enviar o uso no fim, com choices vazio.
  z
    .object({
      object: z.literal("chat.completion.chunk"),
      choices: z.tuple([]),
      usage: usoChatSchema,
    })
    .transform(() => ({ texto: "" })),
]);

const eventoLegadoModeloTutorSchema = z
  .object({
    response: z.string(),
    // Um quadro de chat inválido nunca vira um quadro legado.
    object: z.never().optional(),
    choices: z.never().optional(),
  })
  .transform(({ response }) => ({ texto: response }));

export const eventoModeloTutorSchema = z.union([
  eventoChatModeloTutorSchema,
  eventoLegadoModeloTutorSchema,
]);
