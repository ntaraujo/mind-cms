import { z } from "zod";
import type { ContextoAutenticado } from "./contexto";

import { empresaIdSchema, usuarioIdSchema } from "./ids";
import { aulasPorSemanaSchema } from "./progresso";
import { rotaSessaoOuChaveApi } from "./rota";

const identificadorConfiguravel = z.string().min(1);

export const limiteConclusaoVideoSchema = z.number().min(0).max(1);

const valorDaChave = <const Chave extends string, Valor extends z.ZodType>(
  chave: Chave,
  valor: Valor,
) => z.strictObject({ chave: z.literal(chave), valor });

export const valorConfiguracaoSchema = z.discriminatedUnion("chave", [
  valorDaChave("prioridadeTrilha", z.number().nullable()),
  valorDaChave(
    "trilhaObrigatoria",
    z.strictObject({ prazoEm: z.iso.datetime() }).nullable(),
  ),
  valorDaChave(
    "questionarioPerfilInicial",
    identificadorConfiguravel.nullable(),
  ),
  valorDaChave("regraRecomendacao", identificadorConfiguravel.nullable()),
  valorDaChave("bemEstarLigado", z.boolean()),
  valorDaChave("metaSemanalPadrao", aulasPorSemanaSchema),
  valorDaChave("limiteConclusaoVideo", limiteConclusaoVideoSchema),
]);

export type ValorConfiguracao = z.infer<typeof valorConfiguracaoSchema>;
export type ChaveConfiguracao = ValorConfiguracao["chave"];

const chaveConfiguracaoSchema = z.union(
  valorConfiguracaoSchema.options.map((schema) => schema.shape.chave),
);

export const alvoGlobalConfiguracaoSchema = z.strictObject({
  camada: z.literal("global"),
});

export const alvoDaEmpresaConfiguracaoSchema = z.discriminatedUnion("camada", [
  z.strictObject({ camada: z.literal("empresa"), empresaId: empresaIdSchema }),
  z.strictObject({
    camada: z.literal("turma"),
    empresaId: empresaIdSchema,
    turmaId: identificadorConfiguravel,
  }),
  z.strictObject({
    camada: z.literal("trilha"),
    empresaId: empresaIdSchema,
    trilhaId: identificadorConfiguravel,
  }),
  z.strictObject({
    camada: z.literal("aluno"),
    empresaId: empresaIdSchema,
    alunoId: usuarioIdSchema,
  }),
]);
export const alvoConfiguracaoSchema = z.discriminatedUnion("camada", [
  alvoGlobalConfiguracaoSchema,
  alvoDaEmpresaConfiguracaoSchema,
]);
export type AlvoConfiguracao = z.infer<typeof alvoConfiguracaoSchema>;

const contextoConfiguracaoSchema = z.strictObject({
  empresaId: empresaIdSchema,
  recorte: z
    .discriminatedUnion("camada", [
      z.strictObject({
        camada: z.literal("turma"),
        id: identificadorConfiguravel,
      }),
      z.strictObject({
        camada: z.literal("trilha"),
        id: identificadorConfiguravel,
      }),
    ])
    .nullable(),
  alunoId: usuarioIdSchema.nullable(),
});
export type ContextoConfiguracao = z.infer<typeof contextoConfiguracaoSchema>;

const identificadorSobrescritaSchema = z.strictObject({
  chave: chaveConfiguracaoSchema,
  alvo: alvoConfiguracaoSchema,
});
export type IdentificadorSobrescrita = z.infer<
  typeof identificadorSobrescritaSchema
>;

const origemSobrescritaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("usuario"), usuarioId: usuarioIdSchema }),
  z.strictObject({
    tipo: z.literal("chaveApi"),
    chaveApiId: identificadorConfiguravel,
  }),
]);
export type OrigemSobrescrita = z.infer<typeof origemSobrescritaSchema>;

const gravarSobrescritaSchema = z.strictObject({
  dado: valorConfiguracaoSchema,
  alvo: alvoConfiguracaoSchema,
  expiraEm: z.iso.datetime().nullable(),
  textoVisivel: z.string().nullable(),
});
export type GravarSobrescrita = z.infer<typeof gravarSobrescritaSchema>;

const sobrescritaConfiguracaoSchema = gravarSobrescritaSchema.extend({
  origem: origemSobrescritaSchema,
});
export type SobrescritaConfiguracao = z.infer<
  typeof sobrescritaConfiguracaoSchema
>;

const passoConfiguracaoSchema = z.union([
  sobrescritaConfiguracaoSchema,
  z.strictObject({
    dado: valorConfiguracaoSchema,
    alvo: z.strictObject({ camada: z.literal("padrao") }),
    origem: z.strictObject({ tipo: z.literal("codigo") }),
    expiraEm: z.null(),
    textoVisivel: z.null(),
  }),
]);
export type PassoConfiguracao = z.infer<typeof passoConfiguracaoSchema>;

const lerConfiguracaoSchema = z.strictObject({
  chave: chaveConfiguracaoSchema,
  contexto: contextoConfiguracaoSchema,
});
export type LerConfiguracao = z.infer<typeof lerConfiguracaoSchema>;

const configuracaoResolvidaSchema = z.strictObject({
  vencedora: passoConfiguracaoSchema,
  cadeia: z.array(passoConfiguracaoSchema).readonly(),
});
export type ConfiguracaoResolvida = z.infer<typeof configuracaoResolvidaSchema>;

export const configuracaoEscoposApi = {
  ler: "configuracao:ler",
  alterar: "configuracao:alterar",
} as const;

export const configuracaoContrato = {
  ler: rotaSessaoOuChaveApi((base) =>
    base.input(lerConfiguracaoSchema).output(configuracaoResolvidaSchema),
  ),
  gravar: rotaSessaoOuChaveApi((base) =>
    base.input(gravarSobrescritaSchema).output(sobrescritaConfiguracaoSchema),
  ),
  remover: rotaSessaoOuChaveApi((base) =>
    base
      .input(identificadorSobrescritaSchema)
      .output(z.strictObject({ removida: z.boolean() })),
  ),
};

export const configuracaoAlteradaPayloadSchema =
  identificadorSobrescritaSchema.extend({
    acao: z.enum(["gravada", "removida"]),
  });

/** Padrões explícitos: `null` representa ausência de atribuição ou regra. */
export const padroesConfiguracao = {
  prioridadeTrilha: { chave: "prioridadeTrilha", valor: null },
  trilhaObrigatoria: { chave: "trilhaObrigatoria", valor: null },
  questionarioPerfilInicial: {
    chave: "questionarioPerfilInicial",
    valor: null,
  },
  regraRecomendacao: { chave: "regraRecomendacao", valor: null },
  bemEstarLigado: { chave: "bemEstarLigado", valor: false },
  metaSemanalPadrao: { chave: "metaSemanalPadrao", valor: 2 },
  limiteConclusaoVideo: { chave: "limiteConclusaoVideo", valor: 0.8 },
} as const satisfies {
  readonly [Chave in ChaveConfiguracao]: Extract<
    ValorConfiguracao,
    { chave: Chave }
  >;
};

/** As camadas da configuração, da mais geral para a mais específica. */
export const camadaConfiguracaoSchema = z.enum([
  "padrao",
  "global",
  "empresa",
  "turma",
  "trilha",
  "aluno",
]);
export type CamadaConfiguracao = z.infer<typeof camadaConfiguracaoSchema>;

/**
 * De onde veio uma decisão que o aluno vê. A origem é sempre registrada;
 * `textoVisivel` é o que o aluno lê sobre ela, ou `null` quando a
 * sobrescrita decide não mostrar.
 */
export const origemSchema = z.strictObject({
  camada: camadaConfiguracaoSchema,
  definidaPor: z.string().min(1),
  textoVisivel: z.string().min(1).nullable(),
});
export type Origem = z.infer<typeof origemSchema>;

export type ValorBemEstarLigado = Extract<
  ValorConfiguracao,
  { chave: "bemEstarLigado" }
>;

/** Leitura interna para os módulos; não expõe a gestão de Configuração ao aluno. */
export type LerBemEstarLigado = (
  contexto: Pick<ContextoAutenticado, "empresaId">,
) => Promise<ValorBemEstarLigado>;
