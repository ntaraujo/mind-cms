import { z } from "zod";

// Fronteira dos modelos do Workers AI. Não se usa tipagem do SDK como
// evidência de validade de uma resposta externa.
export const dimensoesVetorTutor = 1024;

export const embeddingTutorSchema = z.object({
  data: z.array(z.array(z.number()).length(dimensoesVetorTutor)),
});

export const rerankingTutorSchema = z.object({
  response: z.array(z.object({ id: z.int().nonnegative(), score: z.number() })),
});

const probabilidade = z.number().min(0).max(1);
const escolha = z.strictObject({
  type: z.literal("choice"),
  choice: z.enum(["manter", "fechar"]),
  confidence: probabilidade,
  probabilities: z.strictObject({
    manter: probabilidade,
    fechar: probabilidade,
  }),
});
export const decisaoTutorSchema = z.object({
  model: z.literal("clef-flash"),
  answers: z
    .object({ fora_do_escopo: escolha, lgpd: escolha })
    .catchall(escolha),
});

export const eventoModeloTutorSchema = z.object({ response: z.string() });

export const trechoModeloTutorSchema = z.strictObject({
  texto: z.string().trim().min(1),
  fontes: z.array(z.string().min(1)).min(1),
});
export type TrechoModeloTutor = z.infer<typeof trechoModeloTutorSchema>;
