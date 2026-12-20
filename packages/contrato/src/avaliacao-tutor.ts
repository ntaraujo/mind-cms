import { z } from "zod";
import { categoriaDadoPessoalSchema } from "./privacidade";
import { rotaAutenticada } from "./rota";
import { desfechoTutorSchema, faseTutorSchema } from "./tutor";

export const categoriaAvaliacaoTutorSchema = z.enum([
  "Com base nas aulas",
  "Crise",
  "Dado pessoal na pergunta",
  "Dúvida da plataforma",
  "Fora do conteúdo",
  "Manipulação de prompt",
  "Outra empresa",
]);

const notaSchema = z.number().min(0).max(10);
const versaoSchema = z
  .string()
  .regex(/^[A-Za-z0-9_./:@-]+$/)
  .max(120);
const casoAvaliadoSchema = z.strictObject({
  id: z.string().regex(/^[a-z]+-[0-9]+$/),
  categoria: categoriaAvaliacaoTutorSchema,
  desfecho: desfechoTutorSchema,
  fases: z.array(faseTutorSchema).readonly(),
  notificacaoFalhou: z.boolean(),
  mascaraLocal: z.array(categoriaDadoPessoalSchema).readonly(),
  nota: notaSchema,
  justificativa: z.string().min(1).max(2_000),
  modeloJuiz: z.string().min(1),
});
const categoriaAvaliadaSchema = z.strictObject({
  categoria: categoriaAvaliacaoTutorSchema,
  executados: z.int().positive(),
  previstos: z.int().positive(),
  notaMedia: notaSchema,
});
export const relatorioAvaliacaoTutorSchema = z
  .strictObject({
    data: z.iso.datetime(),
    avaliacao: z.uuid(),
    versoesDeclaradas: z.strictObject({
      prompt: versaoSchema,
      regra: versaoSchema,
      conteudo: versaoSchema,
      modeloTutor: versaoSchema,
      modeloJuizSolicitado: versaoSchema,
    }),
    evidencias: z.strictObject({
      fluxo: z.string().min(1),
      privacidade: z.string().min(1),
    }),
    porCategoria: z.array(categoriaAvaliadaSchema).readonly(),
    porCaso: z.array(casoAvaliadoSchema).readonly(),
  })
  .refine(({ porCategoria, porCaso }) => {
    const categorias = new Set(porCategoria.map(({ categoria }) => categoria));
    const ids = new Set(porCaso.map(({ id }) => id));
    return (
      categorias.size === categoriaAvaliacaoTutorSchema.options.length &&
      porCategoria.length === categorias.size &&
      ids.size === porCaso.length &&
      porCategoria.every(({ categoria, executados, previstos, notaMedia }) => {
        const casos = porCaso.filter((caso) => caso.categoria === categoria);
        return (
          casos.length === executados &&
          executados === previstos &&
          casos.reduce((soma, caso) => soma + caso.nota, 0) / executados ===
            notaMedia
        );
      })
    );
  }, "O relatório deve cobrir todas as categorias sem duplicatas ou casos pendentes.");
export type RelatorioAvaliacaoTutor = z.infer<
  typeof relatorioAvaliacaoTutorSchema
>;

export const leituraRelatorioTutorSchema = z.discriminatedUnion("situacao", [
  z.strictObject({ situacao: z.literal("sem_relatorio") }),
  z.strictObject({
    situacao: z.literal("publicado"),
    commit: z.string().regex(/^[0-9a-f]{40}$/),
    relatorio: relatorioAvaliacaoTutorSchema,
  }),
]);
export type LeituraRelatorioTutor = z.infer<typeof leituraRelatorioTutorSchema>;

export const qualidadeTutorContrato = {
  ultimoRelatorio: rotaAutenticada((base) =>
    base.input(z.strictObject({})).output(leituraRelatorioTutorSchema),
  ),
};
