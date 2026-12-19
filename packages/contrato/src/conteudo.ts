import { z } from "zod";

import {
  aulaIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

/** Os três pilares da Mind. O pilar dá a cor da jornada em toda a interface. */
export const pilarSchema = z.enum(["flow", "focus", "mastery"]);
export type Pilar = z.infer<typeof pilarSchema>;

export const jornadaSchema = z.strictObject({
  id: jornadaIdSchema,
  pilar: pilarSchema,
  nome: z.string().min(1),
  tema: z.string().min(1),
  descricao: z.string().min(1),
});
export type Jornada = z.infer<typeof jornadaSchema>;

export const formatoAulaSchema = z.enum(["texto", "video"]);
export type FormatoAula = z.infer<typeof formatoAulaSchema>;

export const cursoResumoSchema = z.strictObject({
  id: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  titulo: z.string().min(1),
  subtitulo: z.string().min(1),
  duracaoMinutos: z.int().positive(),
  totalAulas: z.int().positive(),
  formatos: z.array(formatoAulaSchema).min(1).readonly(),
});
export type CursoResumo = z.infer<typeof cursoResumoSchema>;

export const aulaResumoSchema = z.strictObject({
  id: aulaIdSchema,
  titulo: z.string().min(1),
  formato: formatoAulaSchema,
  duracaoMinutos: z.int().positive(),
});
export type AulaResumo = z.infer<typeof aulaResumoSchema>;

export const moduloCursoSchema = z.strictObject({
  id: moduloIdSchema,
  titulo: z.string().min(1),
  aulas: z.array(aulaResumoSchema).min(1).readonly(),
});
export type ModuloCurso = z.infer<typeof moduloCursoSchema>;

export const cursoDetalheSchema = cursoResumoSchema.extend({
  descricao: z.string().min(1),
  objetivos: z.array(z.string().min(1)).min(1).readonly(),
  modulos: z.array(moduloCursoSchema).min(1).readonly(),
});
export type CursoDetalhe = z.infer<typeof cursoDetalheSchema>;

export const referenciaSchema = z.strictObject({
  autoria: z.string().min(1),
  ano: z.int(),
  titulo: z.string().min(1),
});
export type Referencia = z.infer<typeof referenciaSchema>;

/**
 * A aula é uma lista de blocos tipados: os blocos de texto são a etapa
 * "aprender"; "aplique" e "reflita" fecham o ciclo da Mind.
 */
export const blocoAulaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("texto"),
    titulo: z.string().min(1).nullable(),
    paragrafos: z.array(z.string().min(1)).min(1).readonly(),
  }),
  z.strictObject({
    tipo: z.literal("aplique"),
    titulo: z.string().min(1),
    passos: z.array(z.string().min(1)).min(1).readonly(),
  }),
  z.strictObject({
    tipo: z.literal("reflita"),
    pergunta: z.string().min(1),
  }),
  z.strictObject({
    tipo: z.literal("referencias"),
    itens: z.array(referenciaSchema).min(1).readonly(),
  }),
]);
export type BlocoAula = z.infer<typeof blocoAulaSchema>;

export const videoAulaSchema = z.strictObject({
  url: z.string().min(1),
  legendasUrl: z.string().min(1),
  duracaoSegundos: z.int().positive(),
});
export type VideoAula = z.infer<typeof videoAulaSchema>;

const aulaPublicadaBase = z.strictObject({
  id: aulaIdSchema,
  titulo: z.string().min(1),
  resumo: z.string().min(1),
  duracaoMinutos: z.int().positive(),
  blocos: z.array(blocoAulaSchema).min(1).readonly(),
});

export const aulaPublicadaSchema = z.discriminatedUnion("formato", [
  aulaPublicadaBase.extend({ formato: z.literal("texto") }),
  aulaPublicadaBase.extend({
    formato: z.literal("video"),
    video: videoAulaSchema,
  }),
]);
export type AulaPublicada = z.infer<typeof aulaPublicadaSchema>;

export const aulaComContextoSchema = z.strictObject({
  aula: aulaPublicadaSchema,
  curso: z.strictObject({
    id: cursoIdSchema,
    titulo: z.string().min(1),
    jornada: jornadaSchema,
  }),
  modulo: z.strictObject({
    id: moduloIdSchema,
    titulo: z.string().min(1),
    posicao: z.int().positive(),
  }),
  anterior: aulaResumoSchema.nullable(),
  proxima: aulaResumoSchema.nullable(),
});
export type AulaComContexto = z.infer<typeof aulaComContextoSchema>;

export const jornadaComCursosSchema = z.strictObject({
  jornada: jornadaSchema,
  cursos: z.array(cursoResumoSchema).readonly(),
});
export type JornadaComCursos = z.infer<typeof jornadaComCursosSchema>;

/** Rotas de leitura do aluno; tudo já filtrado pelo pacote da empresa. */
export const conteudoContrato = {
  catalogo: rotaAutenticada.output(
    z.strictObject({
      jornadas: z.array(jornadaComCursosSchema).readonly(),
    }),
  ),
  jornada: rotaAutenticada
    .input(z.strictObject({ jornadaId: jornadaIdSchema }))
    .output(jornadaComCursosSchema),
  curso: rotaAutenticada
    .input(z.strictObject({ cursoId: cursoIdSchema }))
    .output(
      z.strictObject({
        curso: cursoDetalheSchema,
        jornada: jornadaSchema,
      }),
    ),
  aula: rotaAutenticada
    .input(z.strictObject({ aulaId: aulaIdSchema }))
    .output(aulaComContextoSchema),
};
