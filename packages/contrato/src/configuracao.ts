import { z } from "zod";
import type { ContextoAutenticado } from "./contexto";

import {
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

/** As camadas da configuração, da mais geral para a mais específica. */
export const camadaConfiguracaoSchema = z.enum([
  "padrao",
  "global",
  "empresa",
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

/** Chave de Configuração compartilhada com o contrato de gestão da #8. */
export const valorBemEstarLigadoSchema = z.strictObject({
  chave: z.literal("bemEstarLigado"),
  valor: z.boolean(),
});
export type ValorBemEstarLigado = z.infer<typeof valorBemEstarLigadoSchema>;

/** Leitura interna para os módulos; não expõe a gestão de Configuração ao aluno. */
export type LerBemEstarLigado = (
  contexto: Pick<ContextoAutenticado, "empresaId">,
) => Promise<ValorBemEstarLigado>;
export const configuracaoEscoposApi = {
  ler: "configuracao:ler",
  alterar: "configuracao:alterar",
} as const;

const destinatarioAtribuicaoSchema = z.discriminatedUnion("camada", [
  z.strictObject({ camada: z.literal("empresa"), empresaId: empresaIdSchema }),
  z.strictObject({
    camada: z.literal("aluno"),
    empresaId: empresaIdSchema,
    alunoId: usuarioIdSchema,
  }),
]);

const cursoAtribuicaoSchema = z.strictObject({
  tipo: z.literal("curso"),
  cursoId: cursoIdSchema,
});
const objetoPrioridadeSchema = z.discriminatedUnion("tipo", [
  cursoAtribuicaoSchema,
  z.strictObject({ tipo: z.literal("jornada"), jornadaId: jornadaIdSchema }),
]);

const dadoAtribuicaoSchema = z.discriminatedUnion("chave", [
  z.strictObject({
    chave: z.literal("trilhaObrigatoria"),
    valor: z.strictObject({
      objeto: cursoAtribuicaoSchema,
      prazoEm: z.iso.date(),
    }),
  }),
  z.strictObject({
    chave: z.literal("prioridadeTrilha"),
    valor: z.strictObject({
      objeto: objetoPrioridadeSchema,
      prioridade: z.number(),
    }),
  }),
]);
export type DadoAtribuicao = z.infer<typeof dadoAtribuicaoSchema>;
export type ObjetoPrioridade = z.infer<typeof objetoPrioridadeSchema>;

const chaveAtribuicaoSchema = z.union(
  dadoAtribuicaoSchema.options.map((opcao) => opcao.shape.chave),
);
const sobrescritaIdSchema = z.string().min(1).brand<"SobrescritaId">();
const gravarSobrescritaSchema = z.strictObject({
  alvo: destinatarioAtribuicaoSchema,
  dado: dadoAtribuicaoSchema,
  expiraEm: z.iso.datetime().nullable(),
  textoVisivel: z.string().trim().min(1).nullable(),
});
export type GravarSobrescrita = z.infer<typeof gravarSobrescritaSchema>;

const sobrescritaSchema = gravarSobrescritaSchema.extend({
  id: sobrescritaIdSchema,
  origem: z.discriminatedUnion("tipo", [
    z.strictObject({ tipo: z.literal("usuario"), usuarioId: usuarioIdSchema }),
    z.strictObject({ tipo: z.literal("codigo") }),
  ]),
});
export type Sobrescrita = z.infer<typeof sobrescritaSchema>;

const cadeiaAtribuicaoSchema = z.strictObject({
  vencedora: sobrescritaSchema,
  cadeia: z.array(sobrescritaSchema).min(1).readonly(),
});
export type CadeiaAtribuicao = z.infer<typeof cadeiaAtribuicaoSchema>;

export const configuracaoAlteradaPayloadSchema = z.strictObject({
  id: sobrescritaIdSchema,
  chave: chaveAtribuicaoSchema,
  acao: z.enum(["gravada", "removida"]),
});

/** Ambos os filtros são explícitos: null representa ausência de filtro. */
export const filtroSobrescritasSchema = z.strictObject({
  chave: chaveAtribuicaoSchema.nullable(),
  alvo: destinatarioAtribuicaoSchema.nullable(),
});
export type FiltroSobrescritas = z.infer<typeof filtroSobrescritasSchema>;

export const configuracaoContrato = {
  cadeia: rotaAutenticada((base) =>
    base
      .input(
        z.strictObject({
          chave: chaveAtribuicaoSchema,
          usuarioId: usuarioIdSchema,
        }),
      )
      .output(z.array(cadeiaAtribuicaoSchema).readonly()),
  ),
  sobrescritas: rotaAutenticada((base) =>
    base
      .input(filtroSobrescritasSchema)
      .output(z.array(sobrescritaSchema).readonly()),
  ),
  gravarSobrescrita: rotaAutenticada((base) =>
    base.input(gravarSobrescritaSchema).output(sobrescritaSchema),
  ),
  removerSobrescrita: rotaAutenticada((base) =>
    base
      .input(z.strictObject({ id: sobrescritaIdSchema }))
      .output(z.strictObject({ removida: z.boolean() })),
  ),
};

export { sobrescritaIdSchema };
