import { z } from "zod";

import { origemSchema } from "./configuracao";
import { pilarSchema } from "./conteudo";
import { eventoAoVivoResumoSchema } from "./eventos-ao-vivo";
import {
  aulaIdSchema,
  cursoIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

export const origemRecomendacaoSchema = z.union([
  origemSchema,
  z.strictObject({
    tipo: z.literal("configuracao"),
    textoVisivel: z.string().min(1).nullable(),
  }),
]);
export type OrigemRecomendacao = z.infer<typeof origemRecomendacaoSchema>;

export const obrigatorioSchema = z.strictObject({
  cursoId: cursoIdSchema,
  prazo: z.iso.date(),
  origem: origemRecomendacaoSchema,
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
        origem: origemRecomendacaoSchema,
      }),
    )
    .readonly(),
});
export type InicioAluno = z.infer<typeof inicioAlunoSchema>;

/** A ordem em que o catálogo aparece para o aluno, da maior prioridade. */
export const ordemCatalogoSchema = z.strictObject({
  cursos: z
    .array(
      z.strictObject({
        cursoId: cursoIdSchema,
        origem: origemRecomendacaoSchema,
      }),
    )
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

export const dadosModeloRecomendacaoSchema = z.object({ response: z.string() });
export const classificacaoModeloRecomendacaoSchema = z.strictObject({
  tema: temaDesafioSchema.nullable(),
});
const frases = new Intl.Segmenter("pt-BR", { granularity: "sentence" });
export const justificativaModeloRecomendacaoSchema = z.strictObject({
  frase: z
    .string()
    .trim()
    .min(1)
    .max(280)
    .refine(
      (texto) => [...frases.segment(texto)].length === 1,
      "A justificativa deve conter uma única frase",
    ),
});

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
  origem: origemRecomendacaoSchema,
});
export type TrilhaSugerida = z.infer<typeof trilhaSugeridaSchema>;

export const resultadoPerfilInicialSchema = z.strictObject({
  perfil: perfilAlunoSchema,
  sugestao: trilhaSugeridaSchema,
});
export type ResultadoPerfilInicial = z.infer<
  typeof resultadoPerfilInicialSchema
>;

const objetoSinalSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("curso"), cursoId: cursoIdSchema }),
  z.strictObject({ tipo: z.literal("jornada"), jornadaId: jornadaIdSchema }),
]);

export const indicadorSinalSchema = z.strictObject({
  tipo: z.literal("indicador"),
  indicador: z.enum(["estresse", "proposito", "seguranca-psicologica"]),
  nivel: z.enum(["baixo", "medio", "alto"]),
});
export type IndicadorSinal = z.infer<typeof indicadorSinalSchema>;

export const sinalIntegracaoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("prioridade"),
    objeto: objetoSinalSchema,
    prioridade: z.number(),
  }),
  z.strictObject({
    tipo: z.literal("obrigatorio"),
    cursoId: cursoIdSchema,
    prazo: z.iso.date(),
  }),
  z.strictObject({
    tipo: z.literal("lembrete"),
    executarEm: z.iso.datetime(),
  }),
  z.strictObject({
    tipo: z.literal("contexto-tutor"),
    resumo: z.string().trim().min(1),
  }),
  z.strictObject({
    tipo: z.literal("checkin"),
    moduloId: moduloIdSchema,
  }),
]);
export type SinalIntegracao = z.infer<typeof sinalIntegracaoSchema>;

const camposSinalSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  validoAte: z.iso.datetime().nullable(),
  textoVisivel: z.string().trim().min(1).nullable(),
});
const sinalExternoSchema = z.union([
  sinalIntegracaoSchema,
  indicadorSinalSchema,
]);
export const receberSinalIntegracaoSchema = camposSinalSchema.extend({
  sinal: sinalExternoSchema,
});
export type ReceberSinalIntegracao = z.infer<
  typeof receberSinalIntegracaoSchema
>;

const checkinConcluidoSinalSchema = z.discriminatedUnion("momento", [
  z.strictObject({
    tipo: z.literal("checkin-concluido"),
    momento: z.literal("inicial"),
    jornadaId: z.null(),
  }),
  z.strictObject({
    tipo: z.literal("checkin-concluido"),
    momento: z.literal("final"),
    jornadaId: jornadaIdSchema,
  }),
]);

// Um check-in confirmado é um fato de jornada, não um indicador individual.
export const sinalCheckinConcluidoPayloadSchema = camposSinalSchema.extend({
  sinal: checkinConcluidoSinalSchema,
  origem: z.strictObject({ tipo: z.literal("bem-estar") }),
  validoAte: z.null(),
  textoVisivel: z.null(),
});
export type SinalCheckinConcluidoPayload = z.infer<
  typeof sinalCheckinConcluidoPayloadSchema
>;

// O horário e a empresa são do envelope; a origem é determinada pelo produtor.
export const sinalRecebidoPayloadSchema = z.union([
  sinalCheckinConcluidoPayloadSchema,
  camposSinalSchema.extend({
    sinal: indicadorSinalSchema,
    origem: z.strictObject({ tipo: z.literal("bem-estar") }),
  }),
  camposSinalSchema.extend({
    sinal: sinalExternoSchema,
    origem: z.strictObject({
      tipo: z.literal("integracao"),
      chaveApiId: z.string().min(1),
    }),
  }),
]);
export type SinalRecebidoPayload = z.infer<typeof sinalRecebidoPayloadSchema>;

// Notificações recebe somente o texto que pode ser mostrado, nunca o indicador
// individual, o identificador da chave de API ou a origem privada da decisão.
export const prioridadeDefinidaPayloadSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  textoVisivel: z.string().min(1).nullable(),
});
export type PrioridadeDefinidaPayload = z.infer<
  typeof prioridadeDefinidaPayloadSchema
>;

// As condições são fechadas; seleção, ordem e textos são dados.
export const condicaoRecomendacaoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    tipo: z.literal("objetivo"),
    objetivo: objetivoAlunoSchema,
  }),
  z.strictObject({
    tipo: z.literal("indicador"),
    indicador: indicadorSinalSchema.shape.indicador,
    nivel: indicadorSinalSchema.shape.nivel,
    requerLideranca: z.boolean(),
  }),
]);
export const alvoRegraRecomendacaoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("curso"), cursoId: cursoIdSchema }),
  z.strictObject({ tipo: z.literal("pilar"), pilar: pilarSchema }),
]);
export const regraRecomendacaoSchema = z.strictObject({
  id: z.string().min(1),
  ordem: z.int().nonnegative(),
  condicao: condicaoRecomendacaoSchema,
  alvo: alvoRegraRecomendacaoSchema,
  textoVisivel: z.string().min(1),
});
export type RegraRecomendacao = z.infer<typeof regraRecomendacaoSchema>;

export const recomendacaoCalculadaSchema = z.strictObject({
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  origem: origemRecomendacaoSchema,
});
export type RecomendacaoCalculada = z.infer<typeof recomendacaoCalculadaSchema>;

export const justificativaRecomendacaoSchema = z.strictObject({
  cursoId: cursoIdSchema,
  textoVisivel: z.string().min(1).nullable(),
});
export type JustificativaRecomendacao = z.infer<
  typeof justificativaRecomendacaoSchema
>;

export const errosRecomendacao = {
  RECOMENDACAO_INDISPONIVEL: {
    status: 503,
    message: "Recomendação indisponível",
  },
  RECOMENDACAO_PRAZO_EXCEDIDO: {
    status: 504,
    message: "Prazo da recomendação excedido",
  },
};

export const visaoAlunoSchema = z.strictObject({ usuarioId: usuarioIdSchema });
export type VisaoAluno = z.infer<typeof visaoAlunoSchema>;

export const recomendacaoContrato = {
  inicioDoAluno: rotaAutenticada((base) =>
    base
      .errors(errosRecomendacao)
      .input(visaoAlunoSchema)
      .output(inicioAlunoSchema),
  ),
  ordemCatalogoDoAluno: rotaAutenticada((base) =>
    base
      .errors(errosRecomendacao)
      .input(visaoAlunoSchema)
      .output(ordemCatalogoSchema),
  ),
  inicio: rotaAutenticada((base) =>
    base.errors(errosRecomendacao).output(inicioAlunoSchema),
  ),
  porQue: rotaAutenticada((base) =>
    base
      .errors(errosRecomendacao)
      .input(z.strictObject({ cursoId: cursoIdSchema }))
      .output(justificativaRecomendacaoSchema),
  ),
  ordemCatalogo: rotaAutenticada((base) =>
    base.errors(errosRecomendacao).output(ordemCatalogoSchema),
  ),
  perfilInicial: rotaAutenticada((base) =>
    base.errors(errosRecomendacao).output(perfilInicialSchema),
  ),
  responderPerfilInicial: rotaAutenticada((base) =>
    base
      .errors(errosRecomendacao)
      .input(responderPerfilInicialSchema)
      .output(resultadoPerfilInicialSchema),
  ),
};
