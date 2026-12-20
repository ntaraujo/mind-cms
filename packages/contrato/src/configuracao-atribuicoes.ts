import { z } from "zod";

import {
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

const destinatarioAtribuicaoSchema = z.discriminatedUnion("camada", [
  z.strictObject({ camada: z.literal("empresa"), empresaId: empresaIdSchema }),
  z.strictObject({
    camada: z.literal("aluno"),
    empresaId: empresaIdSchema,
    alunoId: usuarioIdSchema,
  }),
]);

const cursoAtribuicaoSchema = z.strictObject({
  tipo: z.literal("curso"),
  cursoId: cursoIdSchema,
});
const objetoPrioridadeSchema = z.discriminatedUnion("tipo", [
  cursoAtribuicaoSchema,
  z.strictObject({ tipo: z.literal("jornada"), jornadaId: jornadaIdSchema }),
]);

const dadoAtribuicaoSchema = z.discriminatedUnion("chave", [
  z.strictObject({
    chave: z.literal("trilhaObrigatoria"),
    valor: z.strictObject({
      objeto: cursoAtribuicaoSchema,
      prazoEm: z.iso.date(),
    }),
  }),
  z.strictObject({
    chave: z.literal("prioridadeTrilha"),
    valor: z.strictObject({
      objeto: objetoPrioridadeSchema,
      prioridade: z.number(),
    }),
  }),
]);
export type DadoAtribuicao = z.infer<typeof dadoAtribuicaoSchema>;
export type ObjetoPrioridade = z.infer<typeof objetoPrioridadeSchema>;

const chaveAtribuicaoSchema = z.union(
  dadoAtribuicaoSchema.options.map((opcao) => opcao.shape.chave),
);
const sobrescritaIdSchema = z.string().min(1).brand<"SobrescritaId">();
const gravarSobrescritaAtribuicaoSchema = z.strictObject({
  alvo: destinatarioAtribuicaoSchema,
  dado: dadoAtribuicaoSchema,
  expiraEm: z.iso.datetime().nullable(),
  textoVisivel: z.string().trim().min(1).nullable(),
});
export type GravarSobrescritaAtribuicao = z.infer<
  typeof gravarSobrescritaAtribuicaoSchema
>;

const sobrescritaSchema = gravarSobrescritaAtribuicaoSchema.extend({
  id: sobrescritaIdSchema,
  origem: z.discriminatedUnion("tipo", [
    z.strictObject({ tipo: z.literal("usuario"), usuarioId: usuarioIdSchema }),
    z.strictObject({ tipo: z.literal("codigo") }),
  ]),
});
export type Sobrescrita = z.infer<typeof sobrescritaSchema>;

const cadeiaAtribuicaoSchema = z.strictObject({
  vencedora: sobrescritaSchema,
  cadeia: z.array(sobrescritaSchema).min(1).readonly(),
});
export type CadeiaAtribuicao = z.infer<typeof cadeiaAtribuicaoSchema>;

/** Ambos os filtros são explícitos: null representa ausência de filtro. */
export const filtroSobrescritasSchema = z.strictObject({
  chave: chaveAtribuicaoSchema.nullable(),
  alvo: destinatarioAtribuicaoSchema.nullable(),
});
export type FiltroSobrescritas = z.infer<typeof filtroSobrescritasSchema>;

export const configuracaoAtribuicoesContrato = {
  cadeia: rotaAutenticada((base) =>
    base
      .input(
        z.strictObject({
          chave: chaveAtribuicaoSchema,
          usuarioId: usuarioIdSchema,
        }),
      )
      .output(z.array(cadeiaAtribuicaoSchema).readonly()),
  ),
  sobrescritas: rotaAutenticada((base) =>
    base
      .input(filtroSobrescritasSchema)
      .output(z.array(sobrescritaSchema).readonly()),
  ),
  gravarSobrescrita: rotaAutenticada((base) =>
    base.input(gravarSobrescritaAtribuicaoSchema).output(sobrescritaSchema),
  ),
  removerSobrescrita: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ id: sobrescritaIdSchema }))
      .output(z.strictObject({ removida: z.boolean() })),
  ),
};

export { sobrescritaIdSchema };
