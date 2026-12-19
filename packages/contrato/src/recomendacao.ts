import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const obrigatorioSchema = z.strictObject({
  cursoId: cursoIdSchema,
  prazo: z.iso.date(),
  /** O que o aluno lê sobre a origem; `null` quando a sobrescrita não mostra. */
  textoVisivel: z.string().min(1).nullable(),
});
export type Obrigatorio = z.infer<typeof obrigatorioSchema>;

export const proximoEventoSchema = z.strictObject({
  id: eventoAoVivoIdSchema,
  jornadaId: jornadaIdSchema,
  titulo: z.string().min(1),
  inicio: z.iso.datetime(),
  duracaoMinutos: z.int().positive(),
  modalidade: z.enum(["online", "presencial", "hibrido"]),
  local: z.string().min(1),
});
export type ProximoEvento = z.infer<typeof proximoEventoSchema>;

export const inicioAlunoSchema = z.strictObject({
  obrigatorios: z.array(obrigatorioSchema).readonly(),
  continuar: z
    .strictObject({ aulaId: aulaIdSchema, cursoId: cursoIdSchema })
    .nullable(),
  proximoEvento: proximoEventoSchema.nullable(),
  lembreteReflexao: z
    .strictObject({
      aulaId: aulaIdSchema,
      cursoId: cursoIdSchema,
      acao: z.string().min(1),
    })
    .nullable(),
  recomendados: z
    .array(
      z.strictObject({
        cursoId: cursoIdSchema,
        motivo: z.string().min(1),
      }),
    )
    .readonly(),
});
export type InicioAluno = z.infer<typeof inicioAlunoSchema>;

export const recomendacaoContrato = {
  inicio: rotaAutenticada.output(inicioAlunoSchema),
};
