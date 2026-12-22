import { z } from "zod";

import { paginaEntradaSchema, paginaSchema } from "./paginacao";
import { origemSchema } from "./configuracao";
import { atorServicoSchema } from "./contexto";

import {
  consentimentoIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  pedidoTitularIdSchema,
  registroAuditoriaIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada, rotaServico, rotaTransacaoTitular } from "./rota";

// Capacidade autenticada de composição: não montada no roteador HTTP.
export {
  FalhaResolucaoExclusaoTitular,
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

export const filtroPedidosTitularSchema = z.strictObject({
  estado: estadoPedidoTitularSchema.nullable(),
});
export type FiltroPedidosTitular = z.infer<typeof filtroPedidosTitularSchema>;

// O painel opera pelo protocolo opaco; não precisa saber a identidade do
// titular nem da pessoa que atendeu o pedido.
export const resumoPedidoTitularSchema = pedidoTitularSchema.omit({
  usuarioId: true,
  atendidoPor: true,
});
export type ResumoPedidoTitular = z.infer<typeof resumoPedidoTitularSchema>;
export const pedidosTitularPlataformaSchema = z.strictObject({
  pedidos: z.array(resumoPedidoTitularSchema).readonly(),
});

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

export const leiturasConsumidor = {
  dadosDaPresenca: {
    acao: "leitura_sensivel",
    recurso: "progresso.dadosDaPresenca",
  },
  nomeParaCertificado: {
    acao: "leitura_sensivel",
    recurso: "identidade.nomeParaCertificado",
  },
  dadosDoAluno: {
    acao: "leitura_sensivel",
    recurso: "recomendacao.dadosDoAluno",
  },
  dadosDeEntrega: {
    acao: "leitura_sensivel",
    recurso: "notificacoes.dadosDeEntrega",
  },
} as const;

export type LeituraConsumidor =
  (typeof leiturasConsumidor)[keyof typeof leiturasConsumidor];

export const entradaAuditoriaServicoSchema = z.strictObject({
  acao: acaoAuditoriaSchema,
  recurso: z.enum([
    "identidade.vinculoPorFato",
    leiturasConsumidor.nomeParaCertificado.recurso,
    "empresas.pacoteVigentePorFato",
    "configuracao.atribuicoesRecomendacao",
    "conteudoFatoServico.presenca",
    "conteudoFatoServico.lembretePorConclusao",
    "conteudoFatoServico.catalogo",
    "conteudoPublicacaoServico.aulaAtual",
    "conteudoPublicacaoServico.documentoAtual",
    "midiaTutorServico.lerLegenda",
    "progresso.matriculasRecomendacao",
    leiturasConsumidor.dadosDaPresenca.recurso,
    leiturasConsumidor.dadosDoAluno.recurso,
    leiturasConsumidor.dadosDeEntrega.recurso,
    "privacidade.marcadorRecomendacao",
  ]),
});
export type EntradaAuditoriaServico = z.infer<
  typeof entradaAuditoriaServicoSchema
>;

export class FalhaNegacaoAuditada extends Error {
  readonly #negacao: Error & { readonly code: "SEM_PERMISSAO" };
  readonly #auditoria: Error & { readonly code: "FALHA_AUDITORIA_LOCAL" };

  constructor(
    negacao: Error & { readonly code: "SEM_PERMISSAO" },
    auditoria: Error & { readonly code: "FALHA_AUDITORIA_LOCAL" },
  ) {
    super("Falha de auditoria de acesso negado");
    this.#negacao = negacao;
    this.#auditoria = auditoria;
  }

  get negacao() {
    return this.#negacao;
  }

  get auditoria() {
    return this.#auditoria;
  }
}

export const registrarAuditoriaServicoContrato = rotaServico(
  {
    recurso: "privacidade.registrarAuditoriaServico",
    negativa: "terminal",
    leitura: "nao-sensivel",
  },
  (base) =>
    base
      .input(entradaAuditoriaServicoSchema)
      .output(z.void())
      .errors({
        AUDITORIA_SERVICO_INDISPONIVEL: {
          status: 503,
          message: "Auditoria de serviço indisponível",
        },
        AUDITORIA_SERVICO_SEM_EMPRESA: {
          status: 403,
          message: "Auditoria de serviço sem escopo de empresa",
        },
      }),
);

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
  "servico",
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

export const escopoAuditoriaSchema = z.strictObject({
  empresaId: empresaIdSchema,
});
export type EscopoAuditoria = z.infer<typeof escopoAuditoriaSchema>;
export const registroAuditoriaPlataformaSchema = registroAuditoriaSchema
  .omit({ usuarioId: true })
  .extend({
    servico: atorServicoSchema.nullable(),
    fatoId: eventoDominioIdSchema.nullable(),
  });
export type RegistroAuditoriaPlataforma = z.infer<
  typeof registroAuditoriaPlataformaSchema
>;
export const lerAuditoriaSaidaSchema = z.strictObject({
  registros: z.array(registroAuditoriaPlataformaSchema).readonly(),
});
export type LerAuditoriaSaida = z.infer<typeof lerAuditoriaSaidaSchema>;

/**
 * Quantas vezes cada tipo de dado pessoal foi mascarado numa empresa. Só a
 * contagem: o dado original nunca é guardado. Vem uma linha por categoria,
 * com zero onde nada foi mascarado.
 */
export const contagemMascaramentoSchema = z.strictObject({
  categoria: categoriaDadoPessoalSchema,
  quantidade: z.int().nonnegative(),
});
export type ContagemMascaramento = z.infer<typeof contagemMascaramentoSchema>;
export const contagensMascaramentoSaidaSchema = z.strictObject({
  contagens: z.array(contagemMascaramentoSchema).readonly(),
});
export type ContagensMascaramentoSaida = z.infer<
  typeof contagensMascaramentoSaidaSchema
>;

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
 * recente de cada finalidade. Os pedidos dele vêm paginados, em `meusPedidos`.
 */
export const minhaPrivacidadeSchema = z.strictObject({
  consentimentos: z.array(consentimentoSchema).readonly(),
});
export type MinhaPrivacidade = z.infer<typeof minhaPrivacidadeSchema>;

export class ContextoTitularNecessario extends Error {
  readonly _tag = "ContextoTitularNecessario";
}

export const verificarTitularAtivoTransacional = rotaTransacaoTitular(
  {
    recurso: "privacidade.verificarTitularAtivo",
    negativa: "chamador",
    leitura: "chamador",
  },
  (base) => base.input(z.void()).output(z.boolean()),
);

export const verificarConsentimentoCheckinTransacional = rotaTransacaoTitular(
  {
    recurso: "privacidade.verificarConsentimentoCheckin",
    negativa: "chamador",
    leitura: "chamador",
  },
  (base) =>
    base
      .input(z.strictObject({ consentimentoId: consentimentoIdSchema }))
      .output(z.boolean()),
);

export const privacidadeContrato = {
  registrarAuditoriaServico: registrarAuditoriaServicoContrato,
  mascararTexto: rotaAutenticada(
    {
      recurso: "privacidade.mascararTexto",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.input(mascararTextoEntradaSchema).output(mascararTextoSaidaSchema),
  ),
  registrarConsentimento: rotaAutenticada(
    {
      recurso: "privacidade.registrarConsentimento",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(registrarConsentimentoEntradaSchema)
        .output(consentimentoSchema),
  ),
  criarPedidoTitular: rotaAutenticada(
    {
      recurso: "privacidade.criarPedidoTitular",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.input(criarPedidoTitularEntradaSchema).output(pedidoTitularSchema),
  ),
  atenderPedidoTitular: rotaAutenticada(
    {
      recurso: "privacidade.atenderPedidoTitular",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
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
  listarPedidosTitular: rotaAutenticada(
    {
      recurso: "privacidade.listarPedidosTitular",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .input(filtroPedidosTitularSchema)
        .output(pedidosTitularPlataformaSchema),
  ),
  lerAuditoria: rotaAutenticada(
    {
      recurso: "privacidade.lerAuditoria",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .input(escopoAuditoriaSchema)
        .output(lerAuditoriaSaidaSchema)
        .errors({
          AUDITORIA_INDISPONIVEL: {
            status: 503,
            message: "Auditoria indisponível",
          },
          AUDITORIA_PRAZO_EXCEDIDO: {
            status: 504,
            message: "Prazo da auditoria excedido",
          },
        }),
  ),
  /** Mascaramentos por tipo de dado numa empresa (papel plataforma). */
  contagensMascaramento: rotaAutenticada(
    {
      recurso: "privacidade.contagensMascaramento",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base
        .input(escopoAuditoriaSchema)
        .output(contagensMascaramentoSaidaSchema)
        .errors({
          MASCARAMENTOS_INDISPONIVEIS: {
            status: 503,
            message: "Contagens de mascaramento indisponíveis",
          },
        }),
  ),
  explicarItem: rotaAutenticada(
    {
      recurso: "privacidade.explicarItem",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base.input(explicarItemEntradaSchema).output(explicarItemSaidaSchema),
  ),
  minhaPrivacidade: rotaAutenticada(
    {
      recurso: "privacidade.minhaPrivacidade",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.output(minhaPrivacidadeSchema),
  ),
  /** Os pedidos que o próprio titular abriu, do mais novo para o mais antigo. */
  meusPedidos: rotaAutenticada(
    {
      recurso: "privacidade.meusPedidos",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) =>
      base.input(paginaEntradaSchema).output(paginaSchema(pedidoTitularSchema)),
  ),
};
