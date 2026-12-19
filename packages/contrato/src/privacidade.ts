import { z } from "zod";

import {
  consentimentoIdSchema,
  empresaIdSchema,
  pedidoTitularIdSchema,
  registroAuditoriaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada } from "./rota";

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

const somenteDigitos = (valor: string) => valor.replace(/\D/g, "");

const todosDigitosIguais = (digitos: string) => /^(\d)\1+$/.test(digitos);

const calcularDigito = (
  digitos: string,
  pesos: ReadonlyArray<number>,
  inicio: number,
) => {
  let soma = 0;
  for (const [indice, peso] of pesos.entries()) {
    soma += (digitos.charCodeAt(inicio + indice) - 48) * peso;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
};

const pesosCpfPrimeiro = [10, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const pesosCpfSegundo = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const pesosCnpjPrimeiro = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const pesosCnpjSegundo = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

export const cpfValido = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== 11 || todosDigitosIguais(digitos)) {
    return false;
  }
  return (
    calcularDigito(digitos, pesosCpfPrimeiro, 0) ===
      digitos.charCodeAt(9) - 48 &&
    calcularDigito(digitos, pesosCpfSegundo, 0) ===
      digitos.charCodeAt(10) - 48
  );
};

export const cnpjValido = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== 14 || todosDigitosIguais(digitos)) {
    return false;
  }
  return (
    calcularDigito(digitos, pesosCnpjPrimeiro, 0) ===
      digitos.charCodeAt(12) - 48 &&
    calcularDigito(digitos, pesosCnpjSegundo, 0) ===
      digitos.charCodeAt(13) - 48
  );
};

const regexEmail =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?![A-Za-z0-9.-])/g;
const regexCnpj = /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g;
const regexCpf = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const regexTelefone =
  /(?<![0-9A-Za-z])(?:\+?55[\s.-]?)?(?:\([1-9][0-9]\)|[1-9][0-9])[\s.-]?(?:9[0-9]{4}|[2-5][0-9]{3})[\s.-]?[0-9]{4}(?![0-9A-Za-z])/g;

const regexChaves = [
  /(?<![A-Za-z0-9_-])(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}/g,
  /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{16,}/g,
  /(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{20,}/g,
  /(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{20,}/g,
  /(?<![A-Za-z0-9_-])x(?:ox[baprs]|app)-[A-Za-z0-9-]{10,}/g,
  /(?<![A-Za-z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{10,}/gi,
  /\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|senha|password|token|chave)\b\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}["']?/gi,
  /(?<![0-9A-Fa-f])[0-9A-Fa-f]{32,}(?![0-9A-Fa-f])/g,
];

const substituirPadrao = (
  texto: string,
  padrao: RegExp,
  substituicao: (trecho: string) => string | null,
) => {
  let alterado = false;
  const resultado = texto.replace(padrao, (trecho: string) => {
    const novo = substituicao(trecho);
    if (novo === null) {
      return trecho;
    }
    alterado = true;
    return novo;
  });
  return { texto: resultado, alterado };
};

export const mascararTexto = (texto: string): MascararTextoSaida => {
  let atual = texto;
  const flags = {
    cpf: false,
    cnpj: false,
    email: false,
    telefone: false,
    chaves:
      false as boolean,
  };

  const email = substituirPadrao(atual, regexEmail, () => "[E-MAIL]");
  atual = email.texto;
  flags.email = email.alterado;

  for (const padrao of regexChaves) {
    const chave = substituirPadrao(atual, padrao, () => "[CHAVE]");
    atual = chave.texto;
    flags.chaves = flags.chaves || chave.alterado;
  }

  const cnpj = substituirPadrao(atual, regexCnpj, (trecho) =>
    cnpjValido(trecho) ? "[CNPJ]" : null,
  );
  atual = cnpj.texto;
  flags.cnpj = cnpj.alterado;

  const cpf = substituirPadrao(atual, regexCpf, (trecho) =>
    cpfValido(trecho) ? "[CPF]" : null,
  );
  atual = cpf.texto;
  flags.cpf = cpf.alterado;

  const telefone = substituirPadrao(atual, regexTelefone, () => "[TELEFONE]");
  atual = telefone.texto;
  flags.telefone = telefone.alterado;

  const tiposMascarados: Array<CategoriaDadoPessoal> = [];
  if (flags.cpf) {
    tiposMascarados.push("cpf");
  }
  if (flags.cnpj) {
    tiposMascarados.push("cnpj");
  }
  if (flags.email) {
    tiposMascarados.push("email");
  }
  if (flags.telefone) {
    tiposMascarados.push("telefone");
  }
  if (flags.chaves) {
    tiposMascarados.push("chaves_segredos");
  }

  return { texto: atual, tiposMascarados };
};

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
  usuarioId: usuarioIdSchema,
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
  usuarioId: usuarioIdSchema,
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

export const registroAuditoriaSchema = z.strictObject({
  id: registroAuditoriaIdSchema,
  empresaId: empresaIdSchema,
  usuarioId: usuarioIdSchema,
  acao: acaoAuditoriaSchema,
  recurso: z.string().min(1),
  ocorridoEm: z.iso.datetime(),
});
export type RegistroAuditoria = z.infer<typeof registroAuditoriaSchema>;

export const lerAuditoriaSaidaSchema = z.strictObject({
  registros: z.array(registroAuditoriaSchema).readonly(),
});
export type LerAuditoriaSaida = z.infer<typeof lerAuditoriaSaidaSchema>;

export const camadaOrigemSchema = z.enum([
  "padrao",
  "global",
  "empresa",
  "turma",
  "trilha",
  "aluno",
]);
export type CamadaOrigem = z.infer<typeof camadaOrigemSchema>;

export const explicarItemEntradaSchema = z.strictObject({
  itemId: z.string().min(1),
  camada: camadaOrigemSchema,
  textoVisivel: z.string().min(1).nullable(),
});
export type ExplicarItemEntrada = z.infer<typeof explicarItemEntradaSchema>;

export const explicarItemSaidaSchema = z.strictObject({
  itemId: z.string().min(1),
  explicacao: z.string().min(1),
});
export type ExplicarItemSaida = z.infer<typeof explicarItemSaidaSchema>;

export const privacidadeContrato = {
  mascararTexto: rotaAutenticada((base) =>
    base
      .input(mascararTextoEntradaSchema)
      .output(mascararTextoSaidaSchema),
  ),
  registrarConsentimento: rotaAutenticada((base) =>
    base
      .input(registrarConsentimentoEntradaSchema)
      .output(consentimentoSchema),
  ),
  criarPedidoTitular: rotaAutenticada((base) =>
    base
      .input(criarPedidoTitularEntradaSchema)
      .output(pedidoTitularSchema),
  ),
  atenderPedidoTitular: rotaAutenticada((base) =>
    base
      .input(atenderPedidoTitularEntradaSchema)
      .output(pedidoTitularSchema),
  ),
  lerAuditoria: rotaAutenticada((base) =>
    base.output(lerAuditoriaSaidaSchema),
  ),
  explicarItem: rotaAutenticada((base) =>
    base.input(explicarItemEntradaSchema).output(explicarItemSaidaSchema),
  ),
};
