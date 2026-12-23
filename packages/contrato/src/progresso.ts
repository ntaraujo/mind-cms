import { z } from "zod";

import {
  cursorPaginaSchema,
  paginaEntradaSchema,
  paginaSchema,
} from "./paginacao";
import {
  aulaIdSchema,
  certificadoIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  reflexaoIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada, rotaPublica } from "./rota";

export const situacaoAulaSchema = z.enum([
  "nao_iniciada",
  "em_andamento",
  "concluida",
]);
export type SituacaoAula = z.infer<typeof situacaoAulaSchema>;

export const aulaPublicadaProgressoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    id: aulaIdSchema,
    tipo: z.literal("texto"),
    duracaoMinutos: z.number().nonnegative(),
  }),
  z.strictObject({
    id: aulaIdSchema,
    tipo: z.literal("ao_vivo"),
    duracaoMinutos: z.number().nonnegative(),
  }),
  z.strictObject({
    id: aulaIdSchema,
    tipo: z.literal("video"),
    duracaoMinutos: z.number().nonnegative(),
    duracaoSegundos: z.number().positive().nullable(),
  }),
]);
export type AulaPublicadaProgresso = z.infer<
  typeof aulaPublicadaProgressoSchema
>;

export const cursoPublicadoProgressoSchema = z.strictObject({
  id: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  titulo: z.string().min(1),
  aulas: z.array(aulaPublicadaProgressoSchema).readonly(),
});
export type CursoPublicadoProgresso = z.infer<
  typeof cursoPublicadoProgressoSchema
>;

export const jornadaPublicadaProgressoSchema = z.strictObject({
  id: jornadaIdSchema,
  titulo: z.string().min(1),
  cursos: z.array(cursoIdSchema).readonly(),
});
export type JornadaPublicadaProgresso = z.infer<
  typeof jornadaPublicadaProgressoSchema
>;

export const situacaoCursosProgressoSchema = z.strictObject({
  iniciados: z.array(cursoIdSchema).readonly(),
  concluidos: z.array(cursoIdSchema).readonly(),
});
export type SituacaoCursosProgresso = z.infer<
  typeof situacaoCursosProgressoSchema
>;

export const aulasComReflexaoSchema = z.array(aulaIdSchema).readonly();
export type AulasComReflexao = z.infer<typeof aulasComReflexaoSchema>;

const fracaoSchema = z.number().min(0).max(1);

/**
 * Aula de texto conclui pela ação do aluno. Aula de vídeo conclui sozinha
 * quando a parte assistida (trechos únicos) alcança `fracaoParaConcluir`.
 * Aula ao vivo conclui pela presença registrada no evento.
 */
export const progressoAulaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("texto"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
  }),
  z.strictObject({
    tipo: z.literal("video"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
    posicaoSegundos: z.number().nonnegative(),
    fracaoAssistida: fracaoSchema,
    fracaoParaConcluir: fracaoSchema,
  }),
  z.strictObject({
    tipo: z.literal("ao_vivo"),
    aulaId: aulaIdSchema,
    situacao: situacaoAulaSchema,
  }),
]);
export type ProgressoAula = z.infer<typeof progressoAulaSchema>;

export const certificadoCursoSchema = z.strictObject({
  tipo: z.literal("curso"),
  id: certificadoIdSchema,
  cursoId: cursoIdSchema,
  emitidoEm: z.iso.datetime(),
  codigoSelo: z.string().min(1),
});
export type CertificadoCurso = z.infer<typeof certificadoCursoSchema>;

export const certificadoSchema = z.discriminatedUnion("tipo", [
  certificadoCursoSchema,
  z.strictObject({
    tipo: z.literal("jornada"),
    id: certificadoIdSchema,
    jornadaId: jornadaIdSchema,
    emitidoEm: z.iso.datetime(),
    codigoSelo: z.string().min(1),
  }),
]);
export type Certificado = z.infer<typeof certificadoSchema>;

/** O que o link compartilhável do selo mostra para quem não tem conta. */
export const seloPublicoSchema = z.strictObject({
  codigoSelo: z.string().min(1),
  tipo: z.enum(["curso", "jornada"]),
  titulo: z.string().min(1),
  pessoa: z.string().min(1),
  emitidoEm: z.iso.datetime(),
});
export type SeloPublico = z.infer<typeof seloPublicoSchema>;

export const matriculaSchema = z.strictObject({
  cursoId: cursoIdSchema,
  matriculadoEm: z.iso.datetime(),
});
export type Matricula = z.infer<typeof matriculaSchema>;

export const progressoCursoSchema = z.strictObject({
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  /** `null` enquanto o aluno não se matriculou. */
  matricula: matriculaSchema.nullable(),
  aulas: z.array(progressoAulaSchema).readonly(),
  aulasConcluidas: z.int().nonnegative(),
  totalAulas: z.int().positive(),
  ultimaAtividadeEm: z.iso.datetime().nullable(),
});
export type ProgressoCurso = z.infer<typeof progressoCursoSchema>;

/** O progresso num curso com o certificado dele, que a tela do curso mostra. */
export const progressoCursoComCertificadoSchema = progressoCursoSchema.extend({
  /** `null` enquanto o curso não foi concluído. */
  certificado: certificadoCursoSchema.nullable(),
});
export type ProgressoCursoComCertificado = z.infer<
  typeof progressoCursoComCertificadoSchema
>;

export const atividadeAulaProgressoSchema = z.strictObject({
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  situacao: situacaoAulaSchema,
  atualizadaEm: z.iso.datetime(),
  concluidaEm: z.iso.datetime().nullable(),
});

export const matriculaRecomendacaoSchema = matriculaSchema.extend({
  concluidaEm: z.iso.datetime().nullable(),
});

export const progressoRecomendacaoSchema = z.strictObject({
  matriculas: z.array(matriculaRecomendacaoSchema).readonly(),
  aulas: z.array(atividadeAulaProgressoSchema).readonly(),
  aulasComReflexao: z.array(aulaIdSchema).readonly(),
});
export type ProgressoRecomendacao = z.infer<typeof progressoRecomendacaoSchema>;

export const progressoDoAlunoSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  aulas: z.array(atividadeAulaProgressoSchema).readonly(),
  cursos: z
    .array(
      matriculaRecomendacaoSchema.extend(
        progressoCursoSchema.pick({
          aulasConcluidas: true,
          totalAulas: true,
          ultimaAtividadeEm: true,
        }).shape,
      ),
    )
    .readonly(),
});
export type ProgressoDoAluno = z.infer<typeof progressoDoAlunoSchema>;

/** Faixa de aulas por semana que a meta aceita; a tela oferece a faixa toda. */
export const META_SEMANAL_MINIMA = 1;
export const META_SEMANAL_MAXIMA = 20;
export const aulasPorSemanaSchema = z
  .int()
  .min(META_SEMANAL_MINIMA)
  .max(META_SEMANAL_MAXIMA);

/** Meta semanal escolhida pelo aluno. Faltar um dia não zera nada. */
export const metaSemanalSchema = z.strictObject({
  aulasPorSemana: aulasPorSemanaSchema,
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

/** Reflexão privada: a empresa nunca lê o texto. */
export const reflexaoSchema = z.strictObject({
  id: reflexaoIdSchema,
  aulaId: aulaIdSchema,
  cursoId: cursoIdSchema,
  pergunta: z.string().min(1),
  texto: z.string().min(1),
  enviadaEm: z.iso.datetime(),
});
export type Reflexao = z.infer<typeof reflexaoSchema>;

const cursorReflexoesSchema = cursorPaginaSchema
  .extend({ id: reflexaoIdSchema })
  .nullable();
const paginacaoReflexoesSchema = paginaEntradaSchema.extend({
  cursor: cursorReflexoesSchema,
});
export type PaginacaoReflexoes = z.infer<typeof paginacaoReflexoesSchema>;
const paginaReflexoesSchema = paginaSchema(reflexaoSchema).extend({
  proximoCursor: cursorReflexoesSchema,
});
export type PaginaReflexoes = z.infer<typeof paginaReflexoesSchema>;

export const meuProgressoSchema = z.strictObject({
  totais: z.strictObject({
    aulasConcluidas: z.int().nonnegative(),
    cursosConcluidos: z.int().nonnegative(),
    minutosEstudados: z.int().nonnegative(),
  }),
  metaSemanal: metaSemanalSchema,
  cursos: z.array(progressoCursoSchema).readonly(),
  certificados: z.array(certificadoSchema).readonly(),
});
export type MeuProgresso = z.infer<typeof meuProgressoSchema>;

/** Resposta de toda ação sobre uma aula: o novo estado e o que ela emitiu. */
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
const titularEsperado = z.strictObject({
  usuarioId: usuarioIdSchema,
  empresaId: empresaIdSchema,
});
export type TitularProgresso = z.infer<typeof titularEsperado>;

export const progressoContrato = {
  matricular: rotaAutenticada(
    {
      recurso: "progresso.matricular",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(z.strictObject({ cursoId: cursoIdSchema }))
        .output(progressoCursoSchema),
  ),
  meu: rotaAutenticada(
    { recurso: "progresso.meu", negativa: "dominio", leitura: "autorizacao" },
    (base) => base.output(meuProgressoSchema),
  ),
  /**
   * O diário do próprio aluno, da reflexão mais nova para a mais antiga; com
   * `aulaId`, só as daquela aula.
   */
  minhasReflexoes: rotaAutenticada(
    {
      recurso: "progresso.minhasReflexoes",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .input(
          paginacaoReflexoesSchema.extend({ aulaId: aulaIdSchema.nullable() }),
        )
        .output(paginaReflexoesSchema),
  ),
  paraRecomendacao: rotaAutenticada(
    {
      recurso: "progresso.paraRecomendacao",
      negativa: "dominio",
      leitura: "autorizacao",
    },
    (base) => base.output(progressoRecomendacaoSchema),
  ),
  doAluno: rotaAutenticada(
    { recurso: "progresso.doAluno", negativa: "dominio", leitura: "dominio" },
    (base) =>
      base
        .input(z.strictObject({ usuarioId: usuarioIdSchema }))
        .output(progressoDoAlunoSchema),
  ),
  doCurso: rotaAutenticada(
    {
      recurso: "progresso.doCurso",
      negativa: "dominio",
      leitura: "autorizacao",
    },
    (base) =>
      base
        .input(z.strictObject({ cursoId: cursoIdSchema }))
        .output(progressoCursoComCertificadoSchema),
  ),
  daAula: rotaAutenticada(
    {
      recurso: "progresso.daAula",
      negativa: "dominio",
      leitura: "autorizacao",
    },
    (base) =>
      base
        .input(entradaAula.extend({ titular: titularEsperado }))
        .output(progressoAulaSchema),
  ),
  concluirAulaTexto: rotaAutenticada(
    {
      recurso: "progresso.concluirAulaTexto",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.input(entradaAula).output(resultadoAcaoProgressoSchema),
  ),
  registrarAvancoVideo: rotaAutenticada(
    {
      recurso: "progresso.registrarAvancoVideo",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(
          z.strictObject({
            aulaId: aulaIdSchema,
            titular: titularEsperado,
            posicaoSegundos: z.number().nonnegative(),
            trechos: z.array(trechoAssistidoSchema).readonly(),
          }),
        )
        .output(resultadoAcaoProgressoSchema),
  ),
  enviarReflexao: rotaAutenticada(
    {
      recurso: "progresso.enviarReflexao",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(
          z.strictObject({
            aulaId: aulaIdSchema,
            texto: z.string().trim().min(1).max(4000),
          }),
        )
        .output(reflexaoSchema),
  ),
  definirMetaSemanal: rotaAutenticada(
    {
      recurso: "progresso.definirMetaSemanal",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(z.strictObject({ aulasPorSemana: aulasPorSemanaSchema }))
        .output(metaSemanalSchema),
  ),
  selo: rotaPublica(
    {
      recurso: "progresso.selo",
      negativa: "sem-credencial",
      leitura: "publica",
    },
    (base) =>
      base
        .input(z.strictObject({ codigoSelo: z.string().min(1) }))
        .output(seloPublicoSchema),
  ),
};
