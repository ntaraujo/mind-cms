import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoAoVivoIdSchema,
  jornadaIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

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

export const minimoPessoasNoDashboardDaEmpresa = 5;

export const dashboardSchema = z.strictObject({
  matriculas: z.int().nonnegative().nullable(),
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
