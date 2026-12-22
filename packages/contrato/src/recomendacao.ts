import { z } from "zod";

import { origemSchema } from "./configuracao";
import { pilarSchema } from "./conteudo";
import { eventoAoVivoResumoSchema } from "./eventos-ao-vivo";
import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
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
        motivo: z.string().min(1).nullable(),
        origem: origemSchema,
      }),
    )
    .readonly(),
});
export type InicioAluno = z.infer<typeof inicioAlunoSchema>;
export const inicioAdministrativoSchema = inicioAlunoSchema.omit({
  lembreteReflexao: true,
});
export type InicioAdministrativo = z.infer<typeof inicioAdministrativoSchema>;

/** A ordem em que o catálogo aparece para o aluno, da maior prioridade. */
export const ordemCatalogoSchema = z.strictObject({
  faixas: z.array(z.array(cursoIdSchema).min(1).readonly()).readonly(),
  origens: z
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

const frasesJustificativa = new Intl.Segmenter("pt-BR", {
  granularity: "sentence",
});
export const justificativaPerfilSchema = z
  .string()
  .trim()
  .min(1)
  .max(280)
  .refine((texto) => [...frasesJustificativa.segment(texto)].length === 1);

export const classificacaoModeloRecomendacaoSchema = z.object({
  response: z.object({ tema: temaDesafioSchema.nullable() }),
});

export const justificativaModeloRecomendacaoSchema = z.object({
  response: z.object({ justificativa: justificativaPerfilSchema }),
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
  origem: origemSchema,
});
export type TrilhaSugerida = z.infer<typeof trilhaSugeridaSchema>;

export const provenienciaRecomendacaoSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("atribuicao") }),
  z.strictObject({ tipo: z.literal("regra"), regraId: z.string().min(1) }),
  z.strictObject({
    tipo: z.literal("sinal"),
    sinalId: eventoDominioIdSchema,
    regraId: z.string().min(1).nullable(),
  }),
]);
export const recomendacaoCalculadaSchema = trilhaSugeridaSchema
  .omit({ motivo: true })
  .extend({
    proveniencia: provenienciaRecomendacaoSchema,
    proveniencias: z
      .array(
        z.strictObject({
          cursoId: cursoIdSchema,
          proveniencia: provenienciaRecomendacaoSchema,
        }),
      )
      .readonly(),
  });
export type RecomendacaoCalculada = z.infer<typeof recomendacaoCalculadaSchema>;

export const resultadoPerfilInicialSchema = z.strictObject({
  perfil: perfilAlunoSchema,
  sugestao: trilhaSugeridaSchema,
});
export type ResultadoPerfilInicial = z.infer<
  typeof resultadoPerfilInicialSchema
>;

export const erroBloqueioRecomendacao = {
  RECOMENDACAO_BLOQUEIO_INDISPONIVEL: {
    status: 503,
    message: "Bloqueio de recomendação indisponível",
  },
} as const;

export const errosLeituraRecomendacao = {
  ...erroBloqueioRecomendacao,
  RECOMENDACAO_INDISPONIVEL: {
    status: 503,
    message: "Recomendação indisponível",
  },
  RECOMENDACAO_PRAZO_EXCEDIDO: {
    status: 504,
    message: "Prazo da recomendação excedido",
  },
} as const;

export const errosRecomendacao = {
  ...errosLeituraRecomendacao,
  REGRA_RECOMENDACAO_INDISPONIVEL: {
    status: 503,
    message: "Configuração de regras de recomendação indisponível",
  },
} as const;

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

export const regraRecomendacaoSchema = z.strictObject({
  id: z.string().min(1),
  ordem: z.int().nonnegative(),
  condicao: z.discriminatedUnion("tipo", [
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
  ]),
  alvo: z.discriminatedUnion("tipo", [
    z.strictObject({ tipo: z.literal("curso"), cursoId: cursoIdSchema }),
    z.strictObject({ tipo: z.literal("pilar"), pilar: pilarSchema }),
  ]),
  textoVisivel: z.string().min(1),
});
export type RegraRecomendacao = z.infer<typeof regraRecomendacaoSchema>;

export const regrasRecomendacaoPorEmpresaSchema = z
  .array(
    z.strictObject({
      empresaId: empresaIdSchema,
      regras: z.array(regraRecomendacaoSchema).readonly(),
    }),
  )
  .readonly();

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
export const receberSinalIntegracaoSchema = camposSinalSchema.extend({
  sinal: sinalIntegracaoSchema,
});
export type ReceberSinalIntegracao = z.infer<
  typeof receberSinalIntegracaoSchema
>;

// O horário e a empresa são do envelope; a origem é determinada pelo produtor.
export const sinalRecebidoPayloadSchema = z.union([
  camposSinalSchema.extend({
    sinal: indicadorSinalSchema,
    origem: z.strictObject({ tipo: z.literal("bem-estar") }),
  }),
  camposSinalSchema.extend({
    sinal: z.union([sinalIntegracaoSchema, indicadorSinalSchema]),
    origem: z.strictObject({
      tipo: z.literal("integracao"),
      chaveApiId: z.string().min(1),
    }),
  }),
]);
export type SinalRecebidoPayload = z.infer<typeof sinalRecebidoPayloadSchema>;

export const prioridadeDefinidaPayloadSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
  cursoId: cursoIdSchema,
  jornadaId: jornadaIdSchema,
  textoVisivel: z.string().min(1).nullable(),
});
export type PrioridadeDefinidaPayload = z.infer<
  typeof prioridadeDefinidaPayloadSchema
>;

export const visaoAlunoSchema = z.strictObject({ usuarioId: usuarioIdSchema });
export type VisaoAluno = z.infer<typeof visaoAlunoSchema>;

export const recomendacaoContrato = {
  inicio: rotaAutenticada(
    { recurso: "recomendacao.inicio", negativa: "dominio", leitura: "dominio" },
    (base) => base.errors(errosLeituraRecomendacao).output(inicioAlunoSchema),
  ),
  ordemCatalogo: rotaAutenticada(
    {
      recurso: "recomendacao.ordemCatalogo",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.errors(errosLeituraRecomendacao).output(ordemCatalogoSchema),
  ),
  /** Projeções de leitura para o painel, sem trocar o titular da sessão. */
  inicioDoAluno: rotaAutenticada(
    {
      recurso: "recomendacao.inicioDoAluno",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .errors(errosLeituraRecomendacao)
        .input(visaoAlunoSchema)
        .output(inicioAdministrativoSchema),
  ),
  ordemCatalogoDoAluno: rotaAutenticada(
    {
      recurso: "recomendacao.ordemCatalogoDoAluno",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .errors(errosLeituraRecomendacao)
        .input(visaoAlunoSchema)
        .output(ordemCatalogoSchema),
  ),
  perfilInicial: rotaAutenticada(
    {
      recurso: "recomendacao.perfilInicial",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.errors(erroBloqueioRecomendacao).output(perfilInicialSchema),
  ),
  responderPerfilInicial: rotaAutenticada(
    {
      recurso: "recomendacao.responderPerfilInicial",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .errors(errosRecomendacao)
        .input(responderPerfilInicialSchema)
        .output(resultadoPerfilInicialSchema),
  ),
};
