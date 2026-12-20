import { z } from "zod";

import type { EventoDominio } from "./eventos";
import { empresaIdSchema, eventoDominioIdSchema } from "./ids";
import { receberSinalIntegracaoSchema } from "./recomendacao";
import { rotaChaveApi, rotaSessaoOuChaveApi } from "./rota";

/** Só tópicos de saída documentados; nunca o evento individual do Tutor. */
export const tipoEventoSaidaSchema = z.enum([
  "aula.publicada",
  "matricula.criada",
  "aula.iniciada",
  "aula.concluida",
  "trilha.concluida",
  "reflexao.enviada",
  "presenca.registrada",
  "checkin.respondido",
] satisfies readonly EventoDominio["tipo"][]);
export type TipoEventoSaida = z.infer<typeof tipoEventoSaidaSchema>;

export const destinoWebhookIdSchema = z.uuid().brand<"DestinoWebhookId">();
export const entregaWebhookIdSchema = z.uuid().brand<"EntregaWebhookId">();

// A mensagem da fila carrega só uma referência; o fato permanece no banco.
export const tipoTarefaWebhook = "integracoes.webhook_entregar";
export const tarefaWebhookSchema = z.strictObject({
  tipo: z.literal(tipoTarefaWebhook),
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

const cadastrarDestinoWebhookSchema = z.strictObject({
  url: urlDestinoWebhook,
  eventos: eventosEscolhidos,
});

export const destinoWebhookSchema = cadastrarDestinoWebhookSchema.extend({
  id: destinoWebhookIdSchema,
  criadoEm: z.iso.datetime(),
});
export type DestinoWebhook = z.infer<typeof destinoWebhookSchema>;

export const entregaWebhookSchema = z.strictObject({
  id: entregaWebhookIdSchema,
  eventoId: eventoDominioIdSchema,
  tipo: tipoEventoSaidaSchema,
  situacao: z.enum(["entregue", "falhou", "tentando"]),
  tentativas: z.int().positive(),
  ultimaTentativaEm: z.iso.datetime(),
  codigoResposta: z.int().min(100).max(599).nullable(),
});
export type EntregaWebhook = z.infer<typeof entregaWebhookSchema>;

export const integracoesEscoposApi = {
  ler: "integracoes:ler",
  gerenciar: "integracoes:gerenciar",
  sinais: "integracoes:sinais",
} as const;

export const integracoesContrato = {
  receberSinal: rotaChaveApi((r) =>
    r
      .input(receberSinalIntegracaoSchema)
      .output(z.strictObject({ eventoId: eventoDominioIdSchema })),
  ),
  destinos: {
    listar: rotaSessaoOuChaveApi((r) =>
      r
        .input(z.strictObject({}))
        .output(z.array(destinoWebhookSchema).readonly()),
    ),
    cadastrar: rotaSessaoOuChaveApi((r) =>
      r.input(cadastrarDestinoWebhookSchema).output(destinoWebhookSchema),
    ),
    alterarEventos: rotaSessaoOuChaveApi((r) =>
      r
        .input(porDestino.extend({ eventos: eventosEscolhidos }))
        .output(destinoWebhookSchema),
    ),
    remover: rotaSessaoOuChaveApi((r) =>
      r.input(porDestino).output(destinoWebhookSchema),
    ),
  },
  entregas: rotaSessaoOuChaveApi((r) =>
    r.input(porDestino).output(z.array(entregaWebhookSchema).readonly()),
  ),
};
