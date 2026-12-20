import { z } from "zod";

import { origemSchema } from "./configuracao";
import { eventoAoVivoResumoSchema } from "./eventos-ao-vivo";
import {
  aulaIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  usuarioIdSchema,
} from "./ids";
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

/** O que o aluno quer trabalhar; a recomendação lê como dado. */
export const objetivoAlunoSchema = z.enum([
  "decidir-sob-pressao",
  "proteger-o-foco",
  "reencontrar-sentido",
  "ritmo-sustentavel",
  "fortalecer-o-time",
  "dar-e-receber-feedback",
]);
export type ObjetivoAluno = z.infer<typeof objetivoAlunoSchema>;

/**
 * A lista fechada em que a resposta aberta do perfil é encaixada. O texto
 * da resposta não fica guardado; só o tema.
 */
export const temaDesafioSchema = z.enum([
  "pressao-e-decisao",
  "foco-e-energia",
  "sentido-no-trabalho",
  "conversas-e-conflito",
  "time-e-confianca",
]);
export type TemaDesafio = z.infer<typeof temaDesafioSchema>;

export const perfilAlunoSchema = z.strictObject({
  cargo: z.string().trim().min(1).max(80),
  lidera: z.boolean(),
  objetivos: z.array(objetivoAlunoSchema).min(1).max(3).readonly(),
  /** `null` quando a pessoa não respondeu ou a resposta não coube num tema. */
  tema: temaDesafioSchema.nullable(),
});
export type PerfilAluno = z.infer<typeof perfilAlunoSchema>;

export const perfilInicialSchema = z.discriminatedUnion("estado", [
  z.strictObject({ estado: z.literal("pendente") }),
  z.strictObject({
    estado: z.literal("respondido"),
    perfil: perfilAlunoSchema,
  }),
]);
export type PerfilInicial = z.infer<typeof perfilInicialSchema>;

export const responderPerfilInicialSchema = perfilAlunoSchema
  .omit({ tema: true })
  .extend({
    /** A resposta aberta, já mascarada no aparelho; `null` se pulou. */
    desafio: z.string().trim().min(1).max(1_000).nullable(),
  });
export type ResponderPerfilInicial = z.infer<
  typeof responderPerfilInicialSchema
>;

/** A trilha que o perfil sugere, com o porquê em uma frase. */
export const trilhaSugeridaSchema = z.strictObject({
  jornadaId: jornadaIdSchema,
  cursoId: cursoIdSchema,
  motivo: z.string().min(1),
  origem: origemSchema,
});
export type TrilhaSugerida = z.infer<typeof trilhaSugeridaSchema>;

export const resultadoPerfilInicialSchema = z.strictObject({
  perfil: perfilAlunoSchema,
  sugestao: trilhaSugeridaSchema,
});
export type ResultadoPerfilInicial = z.infer<
  typeof resultadoPerfilInicialSchema
>;

export const visaoAlunoSchema = z.strictObject({ usuarioId: usuarioIdSchema });
export type VisaoAluno = z.infer<typeof visaoAlunoSchema>;

export const recomendacaoContrato = {
  inicio: rotaAutenticada((base) => base.output(inicioAlunoSchema)),
  ordemCatalogo: rotaAutenticada((base) => base.output(ordemCatalogoSchema)),
  /** Projeções de leitura para o painel, sem trocar o titular da sessão. */
  inicioDoAluno: rotaAutenticada((base) =>
    base.input(visaoAlunoSchema).output(inicioAlunoSchema),
  ),
  ordemCatalogoDoAluno: rotaAutenticada((base) =>
    base.input(visaoAlunoSchema).output(ordemCatalogoSchema),
  ),
  perfilInicial: rotaAutenticada((base) => base.output(perfilInicialSchema)),
  responderPerfilInicial: rotaAutenticada((base) =>
    base
      .input(responderPerfilInicialSchema)
      .output(resultadoPerfilInicialSchema),
  ),
};
