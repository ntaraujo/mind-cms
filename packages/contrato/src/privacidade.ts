import { z } from "zod";

import { origemSchema } from "./configuracao";

import {
  consentimentoIdSchema,
  empresaIdSchema,
  pedidoTitularIdSchema,
  registroAuditoriaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

// Capacidade autenticada de composição: não montada no roteador HTTP.
export {
  resolucaoExclusaoTitularSchema,
  type ResolucaoExclusaoTitular,
  type ResolverExclusaoTitular,
} from "./exclusao-titular";

export const categoriaDadoPessoalSchema = z.enum([
  "nome",
  "cpf",
  "cnpj",
  "email",
  "telefone",
  "endereco",
  "chaves_segredos",
  "relato_saude",
]);
export type CategoriaDadoPessoal = z.infer<typeof categoriaDadoPessoalSchema>;

export const mascararTextoEntradaSchema = z.strictObject({
  texto: z.string(),
});
export type MascararTextoEntrada = z.infer<typeof mascararTextoEntradaSchema>;

export const mascararTextoSaidaSchema = z.strictObject({
  texto: z.string(),
  tiposMascarados: z.array(categoriaDadoPessoalSchema).readonly(),
});
export type MascararTextoSaida = z.infer<typeof mascararTextoSaidaSchema>;

export const finalidadeConsentimentoSchema = z
  .string()
  .min(1)
  .brand<"FinalidadeConsentimento">();
export type FinalidadeConsentimento = z.infer<
  typeof finalidadeConsentimentoSchema
>;

export const decisaoConsentimentoSchema = z.enum(["concedido", "revogado"]);
export type DecisaoConsentimento = z.infer<typeof decisaoConsentimentoSchema>;

export const consentimentoSchema = z.strictObject({
  id: consentimentoIdSchema,
  empresaId: empresaIdSchema,
  usuarioId: usuarioIdSchema,
  finalidade: finalidadeConsentimentoSchema,
  decisao: decisaoConsentimentoSchema,
  registradoEm: z.iso.datetime(),
});
export type Consentimento = z.infer<typeof consentimentoSchema>;

export const registrarConsentimentoEntradaSchema = z.strictObject({
  finalidade: finalidadeConsentimentoSchema,
  decisao: decisaoConsentimentoSchema,
});
export type RegistrarConsentimentoEntrada = z.infer<
  typeof registrarConsentimentoEntradaSchema
>;

export const tipoPedidoTitularSchema = z.enum([
  "copia",
  "correcao",
  "exclusao",
  "explicacao",
]);
export type TipoPedidoTitular = z.infer<typeof tipoPedidoTitularSchema>;

export const estadoPedidoTitularSchema = z.enum(["aberto", "atendido"]);
export type EstadoPedidoTitular = z.infer<typeof estadoPedidoTitularSchema>;

export const pedidoTitularSchema = z.strictObject({
  id: pedidoTitularIdSchema,
  empresaId: empresaIdSchema,
  usuarioId: usuarioIdSchema.nullable(),
  tipo: tipoPedidoTitularSchema,
  estado: estadoPedidoTitularSchema,
  criadoEm: z.iso.datetime(),
  prazoEm: z.iso.datetime(),
  atendidoEm: z.iso.datetime().nullable(),
  atendidoPor: usuarioIdSchema.nullable(),
});
export type PedidoTitular = z.infer<typeof pedidoTitularSchema>;

export const criarPedidoTitularEntradaSchema = z.strictObject({
  tipo: tipoPedidoTitularSchema,
});
export type CriarPedidoTitularEntrada = z.infer<
  typeof criarPedidoTitularEntradaSchema
>;

export const atenderPedidoTitularEntradaSchema = z.strictObject({
  pedidoId: pedidoTitularIdSchema,
});
export type AtenderPedidoTitularEntrada = z.infer<
  typeof atenderPedidoTitularEntradaSchema
>;

export const pedidoTitularCriadoPayloadSchema = z.strictObject({
  pedidoId: pedidoTitularIdSchema,
  usuarioId: usuarioIdSchema,
  tipo: tipoPedidoTitularSchema,
  prazoEm: z.iso.datetime(),
});
export type PedidoTitularCriadoPayload = z.infer<
  typeof pedidoTitularCriadoPayloadSchema
>;

export const pedidoTitularAtendidoPayloadSchema = z.strictObject({
  pedidoId: pedidoTitularIdSchema,
  usuarioId: usuarioIdSchema.nullable(),
  tipo: tipoPedidoTitularSchema,
  atendidoEm: z.iso.datetime(),
});
export type PedidoTitularAtendidoPayload = z.infer<
  typeof pedidoTitularAtendidoPayloadSchema
>;

export const acaoAuditoriaSchema = z.enum([
  "leitura_sensivel",
  "acesso_negado",
]);
export type AcaoAuditoria = z.infer<typeof acaoAuditoriaSchema>;

export const entradaAuditoriaSchema = z.strictObject({
  acao: acaoAuditoriaSchema,
  recurso: z.string().min(1),
});
export type EntradaAuditoria = z.infer<typeof entradaAuditoriaSchema>;

// Uma chave de API não representa um titular e não fornece identificador de usuário.
export const registroAuditoriaSolicitadoPayloadSchema = z.union([
  entradaAuditoriaSchema.extend({ usuarioId: usuarioIdSchema }),
  entradaAuditoriaSchema.extend({
    acao: z.literal("acesso_negado"),
    usuarioId: z.null(),
  }),
]);

export const exclusaoUsuarioPayloadSchema = z.strictObject({
  usuarioId: usuarioIdSchema,
});

export const origemAuditoriaSchema = z.enum([
  "rota_privacidade",
  "composicao_privacidade",
  "evento_dominio",
  "evento_chave_api",
]);
export type OrigemAuditoria = z.infer<typeof origemAuditoriaSchema>;

export const expurgoMarcadorPayloadSchema = exclusaoUsuarioPayloadSchema.extend(
  {
    removidoEm: z.iso.datetime(),
    expurgarEm: z.iso.datetime(),
  },
);

export const acaoExpurgoMarcadorSchema = expurgoMarcadorPayloadSchema
  .omit({ expurgarEm: true })
  .extend({
    tipo: z.literal("privacidade.expurgar_marcador"),
    empresaId: empresaIdSchema,
  });
export type AcaoExpurgoMarcador = z.infer<typeof acaoExpurgoMarcadorSchema>;

export const acaoRegistroAuditoriaSchema = acaoAuditoriaSchema.or(
  z.literal("falha_remocao"),
);

export const registroAuditoriaSchema = z.strictObject({
  id: registroAuditoriaIdSchema,
  empresaId: empresaIdSchema,
  usuarioId: usuarioIdSchema.nullable(),
  acao: acaoRegistroAuditoriaSchema,
  recurso: z.string().min(1),
  origem: origemAuditoriaSchema,
  ocorridoEm: z.iso.datetime(),
});
export type RegistroAuditoria = z.infer<typeof registroAuditoriaSchema>;

export const lerAuditoriaSaidaSchema = z.strictObject({
  registros: z.array(registroAuditoriaSchema).readonly(),
});
export type LerAuditoriaSaida = z.infer<typeof lerAuditoriaSaidaSchema>;

export const explicarItemEntradaSchema = origemSchema
  .pick({ camada: true, textoVisivel: true })
  .extend({ itemId: z.string().min(1) });
export type ExplicarItemEntrada = z.infer<typeof explicarItemEntradaSchema>;

export const explicarItemSaidaSchema = z.strictObject({
  itemId: z.string().min(1),
  explicacao: z.string().min(1),
});
export type ExplicarItemSaida = z.infer<typeof explicarItemSaidaSchema>;

/**
 * O que a tela de privacidade mostra ao próprio titular: a decisão mais
 * recente de cada finalidade e os pedidos que ele abriu.
 */
export const minhaPrivacidadeSchema = z.strictObject({
  consentimentos: z.array(consentimentoSchema).readonly(),
  pedidos: z.array(pedidoTitularSchema).readonly(),
});
export type MinhaPrivacidade = z.infer<typeof minhaPrivacidadeSchema>;

export const privacidadeContrato = {
  mascararTexto: rotaAutenticada((base) =>
    base.input(mascararTextoEntradaSchema).output(mascararTextoSaidaSchema),
  ),
  registrarConsentimento: rotaAutenticada((base) =>
    base.input(registrarConsentimentoEntradaSchema).output(consentimentoSchema),
  ),
  criarPedidoTitular: rotaAutenticada((base) =>
    base.input(criarPedidoTitularEntradaSchema).output(pedidoTitularSchema),
  ),
  atenderPedidoTitular: rotaAutenticada((base) =>
    base
      .input(atenderPedidoTitularEntradaSchema)
      .output(pedidoTitularSchema)
      .errors({
        FALHA_REMOCAO_TITULAR: {
          status: 503,
          message: "A remoção da conta ainda não foi confirmada",
        },
      }),
  ),
  lerAuditoria: rotaAutenticada((base) => base.output(lerAuditoriaSaidaSchema)),
  explicarItem: rotaAutenticada((base) =>
    base.input(explicarItemEntradaSchema).output(explicarItemSaidaSchema),
  ),
  minhaPrivacidade: rotaAutenticada((base) =>
    base.output(minhaPrivacidadeSchema),
  ),
};
