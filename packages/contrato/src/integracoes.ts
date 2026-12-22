import { z } from "zod";

import type { TopicosDoConsumidor } from "./assinaturas";
import { empresaIdSchema, eventoDominioIdSchema } from "./ids";
import { receberSinalIntegracaoSchema } from "./recomendacao";
import { rotaAutenticada, rotaChaveApi, rotaSessaoOuChaveApi } from "./rota";

/** Só tópicos de saída documentados; nunca o evento individual do Tutor. */
export type TipoEventoSaida = TopicosDoConsumidor<"worker", "integracoes">;
export const tipoEventoSaidaSchema = z.enum({
  "aula.publicada": "aula.publicada",
  "matricula.criada": "matricula.criada",
  "aula.iniciada": "aula.iniciada",
  "aula.concluida": "aula.concluida",
  "trilha.concluida": "trilha.concluida",
  "reflexao.enviada": "reflexao.enviada",
  "presenca.registrada": "presenca.registrada",
  "checkin.respondido": "checkin.respondido",
} satisfies { [T in TipoEventoSaida]: T });

export const destinoWebhookIdSchema = z.uuid().brand<"DestinoWebhookId">();
export const entregaWebhookIdSchema = z.uuid().brand<"EntregaWebhookId">();

// A mensagem da fila carrega só uma referência; o fato permanece no banco.
export const tipoTarefaWebhook = "integracoes.webhook_entregar";
export const tarefaWebhookSchema = z.strictObject({
  tipo: z.literal(tipoTarefaWebhook),
  publicacaoId: z.uuid(),
  entregaId: entregaWebhookIdSchema,
  empresaId: empresaIdSchema,
});
export type TarefaWebhook = z.infer<typeof tarefaWebhookSchema>;

const urlDestinoWebhook = z.url({ protocol: /^https$/ }).pipe(
  z.string().refine((texto) => {
    const { username, password, hash } = new URL(texto);
    return username === "" && password === "" && hash === "";
  }, "Use uma URL HTTPS sem credenciais ou fragmento."),
);

const eventosEscolhidos = z.array(tipoEventoSaidaSchema).readonly();
const porDestino = z.strictObject({ destinoId: destinoWebhookIdSchema });

const dadosDestinoWebhookSchema = z.strictObject({
  url: urlDestinoWebhook,
  eventos: eventosEscolhidos,
});

// Chave HMAC de 32 bytes em base64url canônico, sem padding.
export const chaveWebhookSchema = z
  .base64url()
  .length(43)
  .refine(
    (texto) => /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(texto),
    "A chave do webhook deve codificar 32 bytes aleatórios em base64url sem padding.",
  );
const cadastrarDestinoWebhookSchema = dadosDestinoWebhookSchema.extend({
  segredo: chaveWebhookSchema,
});
export type CadastrarDestinoWebhook = z.infer<
  typeof cadastrarDestinoWebhookSchema
>;

export const destinoWebhookSchema = dadosDestinoWebhookSchema.extend({
  id: destinoWebhookIdSchema,
  criadoEm: z.iso.datetime(),
});
export type DestinoWebhook = z.infer<typeof destinoWebhookSchema>;

export const resultadoTentativaWebhookSchema = z.enum([
  "entregue",
  "entregue_falha_liberacao",
  "http",
  "http_falha_liberacao",
  "transporte",
  "assinatura_importar_chave",
  "assinatura_assinar",
  "assinatura_preparar_requisicao",
  "transporte_abortado",
  "transporte_rede",
  "transporte_type_error",
  "prazo",
  "protecao_validar_chave",
  "protecao_importar_chave",
  "protecao_selar",
  "segredo_validar_envelope",
  "segredo_autenticar_envelope",
  "cancelada",
  "encerrada_por_nova_tentativa",
  "encerrada_por_entrega",
  "esgotada",
]);

const tentativaWebhookSchema = z.strictObject({
  numero: z.int().positive(),
  iniciadaEm: z.iso.datetime(),
  finalizadaEm: z.iso.datetime().nullable(),
  resultado: resultadoTentativaWebhookSchema.nullable(),
  codigoResposta: z.int().min(100).max(599).nullable(),
});

export const entregaWebhookSchema = z.strictObject({
  id: entregaWebhookIdSchema,
  eventoId: eventoDominioIdSchema,
  tipo: tipoEventoSaidaSchema,
  situacao: z.enum([
    "aguardando",
    "entregue",
    "falhou",
    "tentando",
    "cancelada",
    "esgotada",
  ]),
  tentativas: z.int().nonnegative(),
  ultimaTentativaEm: z.iso.datetime().nullable(),
  codigoResposta: z.int().min(100).max(599).nullable(),
  historicoTentativas: z.array(tentativaWebhookSchema).readonly(),
});
export type EntregaWebhook = z.infer<typeof entregaWebhookSchema>;

export const integracoesEscoposApi = {
  ler: "integracoes:ler",
  gerenciar: "integracoes:gerenciar",
  sinais: "integracoes:sinais",
} as const;

export const errosSegredoWebhook = {
  PROTECAO_WEBHOOK_INDISPONIVEL: {
    status: 503,
    message: "A proteção do segredo de webhook está indisponível",
  },
} as const;

export const integracoesContrato = {
  receberSinal: rotaChaveApi(
    {
      recurso: "integracoes.receberSinal",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (r) =>
      r
        .input(receberSinalIntegracaoSchema)
        .output(z.strictObject({ eventoId: eventoDominioIdSchema })),
  ),
  destinos: {
    listar: rotaSessaoOuChaveApi(
      {
        recurso: "integracoes.destinos.listar",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (r) =>
        r
          .input(z.strictObject({}))
          .output(z.array(destinoWebhookSchema).readonly()),
    ),
    cadastrar: rotaAutenticada(
      {
        recurso: "integracoes.destinos.cadastrar",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (r) =>
        r
          .errors(errosSegredoWebhook)
          .input(cadastrarDestinoWebhookSchema)
          .output(destinoWebhookSchema),
    ),
    rotacionarSegredo: rotaAutenticada(
      {
        recurso: "integracoes.destinos.rotacionarSegredo",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (r) =>
        r
          .errors(errosSegredoWebhook)
          .input(porDestino.extend({ segredo: chaveWebhookSchema }))
          .output(destinoWebhookSchema),
    ),
    alterarEventos: rotaSessaoOuChaveApi(
      {
        recurso: "integracoes.destinos.alterarEventos",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (r) =>
        r
          .input(porDestino.extend({ eventos: eventosEscolhidos }))
          .output(destinoWebhookSchema),
    ),
    remover: rotaSessaoOuChaveApi(
      {
        recurso: "integracoes.destinos.remover",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (r) => r.input(porDestino).output(destinoWebhookSchema),
    ),
  },
  entregas: rotaSessaoOuChaveApi(
    {
      recurso: "integracoes.entregas",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (r) => r.input(porDestino).output(z.array(entregaWebhookSchema).readonly()),
  ),
};
