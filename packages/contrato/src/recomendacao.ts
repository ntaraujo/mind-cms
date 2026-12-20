import { z } from "zod";

import { origemSchema } from "./configuracao";
import { eventoAoVivoResumoSchema } from "./eventos-ao-vivo";
import { aulaIdSchema, cursoIdSchema } from "./ids";
import { rotaAutenticada } from "./rota";

export const obrigatorioSchema = z.strictObject({
  cursoId: cursoIdSchema,
  prazo: z.iso.date(),
  origem: origemSchema,
});
export type Obrigatorio = z.infer<typeof obrigatorioSchema>;

/** Cada item do Início diz de onde veio, para o "por que estou vendo isso?". */
export const inicioAlunoSchema = z.strictObject({
  obrigatorios: z.array(obrigatorioSchema).readonly(),
  continuar: z
    .strictObject({
      aulaId: aulaIdSchema,
      cursoId: cursoIdSchema,
      origem: origemSchema,
    })
    .nullable(),
  proximoEvento: z
    .strictObject({ evento: eventoAoVivoResumoSchema, origem: origemSchema })
    .nullable(),
  lembreteReflexao: z
    .strictObject({
      aulaId: aulaIdSchema,
      cursoId: cursoIdSchema,
      acao: z.string().min(1),
      origem: origemSchema,
    })
    .nullable(),
  recomendados: z
    .array(
      z.strictObject({
        cursoId: cursoIdSchema,
        motivo: z.string().min(1),
        origem: origemSchema,
      }),
    )
    .readonly(),
});
export type InicioAluno = z.infer<typeof inicioAlunoSchema>;

/** A ordem em que o catálogo aparece para o aluno, da maior prioridade. */
export const ordemCatalogoSchema = z.strictObject({
  cursos: z
    .array(z.strictObject({ cursoId: cursoIdSchema, origem: origemSchema }))
    .readonly(),
});
export type OrdemCatalogo = z.infer<typeof ordemCatalogoSchema>;

export const recomendacaoContrato = {
  inicio: rotaAutenticada((base) => base.output(inicioAlunoSchema)),
  ordemCatalogo: rotaAutenticada((base) => base.output(ordemCatalogoSchema)),
};
