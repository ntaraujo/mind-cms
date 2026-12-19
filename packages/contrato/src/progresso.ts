import { z } from "zod";

import {
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  reflexaoIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const situacaoAulaSchema = z.enum([
  "nao_iniciada",
  "em_andamento",
  "concluida",
]);
export type SituacaoAula = z.infer<typeof situacaoAulaSchema>;

const fracaoSchema = z.number().min(0).max(1);

/**
 * Aula de texto conclui pela ação do aluno. Aula de vídeo conclui sozinha
 * quando a parte assistida (trechos únicos) alcança `fracaoParaConcluir`.
 */
export const progressoAulaSchema = z.discriminatedUnion("formato", [
  z.strictObject({
    formato: z.literal("texto"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
  }),
  z.strictObject({
    formato: z.literal("video"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
    posicaoSegundos: z.number().nonnegative(),
    fracaoAssistida: fracaoSchema,
    fracaoParaConcluir: fracaoSchema,
  }),
]);
export type ProgressoAula = z.infer<typeof progressoAulaSchema>;

export const certificadoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("curso"),
    id: certificadoIdSchema,
    cursoId: cursoIdSchema,
    emitidoEm: z.iso.datetime(),
    codigoSelo: z.string().min(1),
  }),
  z.strictObject({
    tipo: z.literal("jornada"),
    id: certificadoIdSchema,
    jornadaId: jornadaIdSchema,
    emitidoEm: z.iso.datetime(),
    codigoSelo: z.string().min(1),
  }),
]);
export type Certificado = z.infer<typeof certificadoSchema>;

export const progressoCursoSchema = z.strictObject({
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  aulas: z.array(progressoAulaSchema).readonly(),
  aulasConcluidas: z.int().nonnegative(),
  totalAulas: z.int().positive(),
  ultimaAtividadeEm: z.iso.datetime().nullable(),
});
export type ProgressoCurso = z.infer<typeof progressoCursoSchema>;

/** Meta semanal escolhida pelo aluno. Faltar um dia não zera nada. */
export const metaSemanalSchema = z.strictObject({
  aulasPorSemana: z.int().min(1).max(20),
  origem: z.enum(["padrao", "aluno"]),
  semana: z.strictObject({
    inicio: z.iso.date(),
    dias: z
      .array(
        z.strictObject({
          data: z.iso.date(),
          aulasConcluidas: z.int().nonnegative(),
        }),
      )
      .length(7)
      .readonly(),
    aulasConcluidas: z.int().nonnegative(),
  }),
});
export type MetaSemanal = z.infer<typeof metaSemanalSchema>;

export const reflexaoSchema = z.strictObject({
  id: reflexaoIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  pergunta: z.string().min(1),
  texto: z.string().min(1),
  enviadaEm: z.iso.datetime(),
});
export type Reflexao = z.infer<typeof reflexaoSchema>;

export const meuProgressoSchema = z.strictObject({
  totais: z.strictObject({
    aulasConcluidas: z.int().nonnegative(),
    cursosConcluidos: z.int().nonnegative(),
    minutosEstudados: z.int().nonnegative(),
  }),
  metaSemanal: metaSemanalSchema,
  cursos: z.array(progressoCursoSchema).readonly(),
  certificados: z.array(certificadoSchema).readonly(),
  reflexoes: z.array(reflexaoSchema).readonly(),
});
export type MeuProgresso = z.infer<typeof meuProgressoSchema>;

/** Resposta de toda ação de progresso: o novo estado e o que ela emitiu. */
export const resultadoAcaoProgressoSchema = z.strictObject({
  progresso: progressoAulaSchema,
  certificadosEmitidos: z.array(certificadoSchema).readonly(),
});
export type ResultadoAcaoProgresso = z.infer<
  typeof resultadoAcaoProgressoSchema
>;

export const trechoAssistidoSchema = z
  .strictObject({
    inicioSegundos: z.number().nonnegative(),
    fimSegundos: z.number().nonnegative(),
  })
  .refine((trecho) => trecho.fimSegundos > trecho.inicioSegundos, {
    message: "O fim do trecho vem depois do início",
  });
export type TrechoAssistido = z.infer<typeof trechoAssistidoSchema>;

const entradaAula = z.strictObject({ aulaId: aulaIdSchema });

export const progressoContrato = {
  meu: rotaAutenticada.output(meuProgressoSchema),
  doCurso: rotaAutenticada
    .input(z.strictObject({ cursoId: cursoIdSchema }))
    .output(progressoCursoSchema),
  daAula: rotaAutenticada.input(entradaAula).output(progressoAulaSchema),
  iniciarAula: rotaAutenticada
    .input(entradaAula)
    .output(resultadoAcaoProgressoSchema),
  concluirAulaTexto: rotaAutenticada
    .input(entradaAula)
    .output(resultadoAcaoProgressoSchema),
  registrarAvancoVideo: rotaAutenticada
    .input(
      z.strictObject({
        aulaId: aulaIdSchema,
        posicaoSegundos: z.number().nonnegative(),
        trechos: z.array(trechoAssistidoSchema).readonly(),
      }),
    )
    .output(resultadoAcaoProgressoSchema),
  definirMetaSemanal: rotaAutenticada
    .input(z.strictObject({ aulasPorSemana: z.int().min(1).max(20) }))
    .output(metaSemanalSchema),
};
