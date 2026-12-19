import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const matriculaCriadaPayloadSchema = z.strictObject({
  matriculaId: z.string().min(1),
  alunoId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
});
export type MatriculaCriadaPayload = z.infer<
  typeof matriculaCriadaPayloadSchema
>;

export const aulaIniciadaPayloadSchema = z.strictObject({
  alunoId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  aulaId: aulaIdSchema,
  ordemAula: z.int().nonnegative(),
});
export type AulaIniciadaPayload = z.infer<typeof aulaIniciadaPayloadSchema>;

export const aulaConcluidaPayloadSchema = z.strictObject({
  alunoId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  aulaId: aulaIdSchema,
  ordemAula: z.int().nonnegative(),
});
export type AulaConcluidaPayload = z.infer<typeof aulaConcluidaPayloadSchema>;

export const cursoConcluidoPayloadSchema = z.strictObject({
  alunoId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
});
export type CursoConcluidoPayload = z.infer<typeof cursoConcluidoPayloadSchema>;

export const presencaRegistradaPayloadSchema = z.strictObject({
  eventoId: eventoAoVivoIdSchema,
  alunoId: usuarioIdSchema,
});
export type PresencaRegistradaPayload = z.infer<
  typeof presencaRegistradaPayloadSchema
>;

export const inscricaoConfirmadaPayloadSchema = z.strictObject({
  eventoId: eventoAoVivoIdSchema,
  alunoId: usuarioIdSchema,
});
export type InscricaoConfirmadaPayload = z.infer<
  typeof inscricaoConfirmadaPayloadSchema
>;

export const tutorRespondidoPayloadSchema = z.strictObject({
  tema: z.string().min(1),
  teveFonte: z.boolean(),
  latenciaMs: z.int().nonnegative(),
});
export type TutorRespondidoPayload = z.infer<
  typeof tutorRespondidoPayloadSchema
>;

export const filtroDashboardSchema = z.strictObject({
  inicio: z.iso.datetime(),
  fim: z.iso.datetime(),
  jornadaId: jornadaIdSchema.nullable(),
  empresaId: empresaIdSchema.nullable(),
});
export type FiltroDashboard = z.infer<typeof filtroDashboardSchema>;

export const aulaAbandonoSchema = z.strictObject({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  iniciaram: z.int().nonnegative(),
  abandonaram: z.int().nonnegative(),
  taxaAbandono: z.number().min(0).max(1),
});
export type AulaAbandono = z.infer<typeof aulaAbandonoSchema>;

export const eventoPresencaSchema = z.strictObject({
  eventoId: eventoAoVivoIdSchema,
  inscritos: z.int().nonnegative(),
  presentes: z.int().nonnegative(),
});
export type EventoPresenca = z.infer<typeof eventoPresencaSchema>;

export const dashboardSchema = z.strictObject({
  matriculas: z.int().nonnegative(),
  taxaConclusao: z.number().min(0).max(1).nullable(),
  aulasMaisAbandono: z.array(aulaAbandonoSchema).readonly(),
  eventos: z.array(eventoPresencaSchema).readonly(),
});
export type Dashboard = z.infer<typeof dashboardSchema>;

export const metricasContrato = {
  dashboard: rotaAutenticada((base) =>
    base.input(filtroDashboardSchema).output(dashboardSchema),
  ),
};
